import {measureAuth, type AuthTiming} from "./auth-timing";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {InjectRepository} from "@nestjs/typeorm";
import type {FastifyRequest} from "fastify";
import type {ProfilePreferences} from "@poo-diary/shared";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPublicKey,
  randomBytes,
  verify,
} from "crypto";
import type {JsonWebKey} from "crypto";
import {DataSource, Repository} from "typeorm";
import {
  AccountAccessLogEntity,
  AppSessionEntity,
  MercuryUserEntity,
  OidcAuthTransactionEntity,
} from "./auth.entities";
import type {AdminAccess, AuthPrincipal} from "./auth.types";
import {hasMercuryAdminRole} from "./admin-role";
import {createPkcePair, safeInternalPath} from "./auth.utils";
import {MercuryIdentityService} from "./mercury-identity.service";
import {DormantAccountException} from "./dormant-account.exception";
import {deletePooDiaryAccountData} from "./account-deletion";

interface OidcMetadata {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  end_session_endpoint: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  id_token?: string;
  expires_in: number;
  refresh_expires_in?: number;
}

interface TokenClaims {
  sub: string;
  iss: string;
  aud: string | string[];
  exp: number;
  nonce?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  preferred_username?: string;
  azp?: string;
  realm_access?: {roles?: string[]};
  resource_access?: Record<string, {roles?: string[]}>;
}

const LAST_SEEN_INTERVAL_MS = 5 * 60 * 1000;
const DEFAULT_SESSION_TTL_DAYS = 30;
const SSO_HINT_TTL_SECONDS = 60 * 60 * 24 * 365;
const AUTH_TRANSACTION_TTL_MS = 10 * 60 * 1000;
const DEFAULT_OIDC_ISSUER = "https://accounts.mercury-lab.uk/realms/mercury";
const DEFAULT_OIDC_CLIENT_ID = "poo-diary-web";
const DEFAULT_APP_BASE_URL = "http://localhost:3000";

@Injectable()
export class AuthService {
  private readonly pendingTouches = new Set<string>();
  private metadataCache?: Promise<OidcMetadata>;
  private jwksCache?: {expiresAt: number; keys: JsonWebKey[]};

  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
    private readonly mercuryIdentity: MercuryIdentityService,
    @InjectRepository(MercuryUserEntity)
    private readonly mercuryUsers: Repository<MercuryUserEntity>,
    @InjectRepository(OidcAuthTransactionEntity)
    private readonly authTransactions: Repository<OidcAuthTransactionEntity>,
    @InjectRepository(AppSessionEntity)
    private readonly sessions: Repository<AppSessionEntity>,
  ) {}

  get cookieNames() {
    const secure = this.isProduction;
    return {
      secure,
      session: secure ? "__Host-poo_diary_session" : "poo_diary_session",
      transaction: secure ? "__Host-poo_diary_oidc" : "poo_diary_oidc",
      ssoHint: "poo_diary_sso_hint",
      logout: "poo_diary_logout",
      attempt: "poo_diary_sso_attempt",
      dormant: "poo_diary_dormant",
    };
  }

  private get isProduction(): boolean {
    return this.config.get<string>("NODE_ENV") === "production";
  }

  /**
   * 운영 환경에서는 필수 설정이 비어 있을 때 개발용 기본값으로 조용히 대체하지
   * 않고 설정 오류를 명확히 알린다. 개발·테스트 환경의 기본값은 유지한다.
   */
  private configured(key: string, developmentDefault: string): string {
    const value = this.config.get<string>(key)?.trim();
    if (value) return value;
    if (this.isProduction) {
      throw new ServiceUnavailableException(
        `${key} must be configured in production`,
      );
    }
    return developmentDefault;
  }

  private validUrl(name: string, value: string): string {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new ServiceUnavailableException(`${name} must be an absolute URL`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new ServiceUnavailableException(`${name} must use http or https`);
    }
    if (this.isProduction) {
      if (url.protocol !== "https:") {
        throw new ServiceUnavailableException(
          `${name} must use https in production`,
        );
      }
      if (
        ["localhost", "127.0.0.1", "[::1]", "0.0.0.0"].includes(url.hostname)
      ) {
        throw new ServiceUnavailableException(
          `${name} must not point to localhost in production`,
        );
      }
    }
    return value;
  }

  private get issuer(): string {
    const value = this.configured(
      "OIDC_ISSUER",
      DEFAULT_OIDC_ISSUER,
    ).replace(/\/$/, "");
    return this.validUrl("OIDC_ISSUER", value);
  }

  private get clientId(): string {
    return this.configured("OIDC_CLIENT_ID", DEFAULT_OIDC_CLIENT_ID);
  }

  private get appBaseUrl(): string {
    const value = this.configured(
      "APP_BASE_URL",
      DEFAULT_APP_BASE_URL,
    ).replace(/\/$/, "");
    return this.validUrl("APP_BASE_URL", value);
  }

  private get callbackUrl(): string {
    const configured = this.config.get<string>("OIDC_REDIRECT_URI")?.trim();
    return this.validUrl(
      "OIDC_REDIRECT_URI",
      configured || `${this.appBaseUrl}/api/auth/callback/keycloak`,
    );
  }

  private get postLogoutRedirectUrl(): string {
    const configured = this.config
      .get<string>("OIDC_POST_LOGOUT_REDIRECT_URI")
      ?.trim();
    return this.validUrl(
      "OIDC_POST_LOGOUT_REDIRECT_URI",
      configured || `${this.appBaseUrl}/`,
    );
  }

  private get sessionTtlSeconds(): number {
    const configuredDays = Number(
      this.config.get<string>(
        "OIDC_APP_SESSION_DAYS",
        String(DEFAULT_SESSION_TTL_DAYS),
      ),
    );
    const days = Number.isFinite(configuredDays)
      ? Math.min(90, Math.max(1, configuredDays))
      : DEFAULT_SESSION_TTL_DAYS;
    return Math.floor(days * 24 * 60 * 60);
  }

  private hash(value: string): string {
    return createHash("sha256").update(value).digest("hex");
  }

  private randomUrlSafe(bytes = 32): string {
    return randomBytes(bytes).toString("base64url");
  }

  private cookie(
    name: string,
    value: string,
    options: {maxAge?: number; httpOnly?: boolean} = {},
  ): string {
    const parts = [
      `${name}=${encodeURIComponent(value)}`,
      "Path=/",
      "SameSite=Lax",
    ];
    if (options.httpOnly !== false) parts.push("HttpOnly");
    if (this.cookieNames.secure) parts.push("Secure");
    if (options.maxAge !== undefined) parts.push(`Max-Age=${options.maxAge}`);
    return parts.join("; ");
  }

  clearCookie(name: string): string {
    return this.cookie(name, "", {maxAge: 0});
  }

  dormantCookie(): string {
    return this.cookie(this.cookieNames.dormant, "1", {
      maxAge: 60 * 60 * 24 * 30,
      httpOnly: false,
    });
  }

  parseCookies(request: FastifyRequest): Record<string, string> {
    const raw = request.headers.cookie ?? "";
    return Object.fromEntries(
      raw
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const index = part.indexOf("=");
          if (index <= 0) return ["", ""];
          let value = part.slice(index + 1);
          try {
            value = decodeURIComponent(value);
          } catch {
            // 잘못 인코딩된 쿠키는 원문으로 두고 각 검증 단계에서 거부한다.
          }
          return [part.slice(0, index), value];
        })
        .filter(([name]) => Boolean(name)),
    );
  }

  private encryptionKey(): Buffer {
    const encoded = this.config.get<string>("OIDC_SESSION_ENCRYPTION_KEY");
    if (!encoded) {
      throw new ServiceUnavailableException(
        "OIDC_SESSION_ENCRYPTION_KEY is required",
      );
    }
    const key = Buffer.from(encoded, "base64");
    if (key.length !== 32) {
      throw new ServiceUnavailableException(
        "OIDC_SESSION_ENCRYPTION_KEY must be a base64-encoded 32-byte key",
      );
    }
    return key;
  }

  private encrypt(value: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.encryptionKey(), iv);
    const ciphertext = Buffer.concat([
      cipher.update(value, "utf8"),
      cipher.final(),
    ]);
    return [iv, cipher.getAuthTag(), ciphertext]
      .map((part) => part.toString("base64url"))
      .join(".");
  }

  private decrypt(value: string): string {
    const [iv, tag, ciphertext] = value
      .split(".")
      .map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", this.encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  }

  private async metadata(): Promise<OidcMetadata> {
    if (!this.metadataCache) {
      this.metadataCache = fetch(
        `${this.issuer}/.well-known/openid-configuration`,
      )
        .then(async (response) => {
          if (!response.ok)
            throw new Error(`OIDC discovery failed: ${response.status}`);
          return (await response.json()) as OidcMetadata;
        })
        .catch((error) => {
          this.metadataCache = undefined;
          throw error;
        });
    }
    return this.metadataCache;
  }

  private async jwks(): Promise<JsonWebKey[]> {
    if (this.jwksCache && this.jwksCache.expiresAt > Date.now()) {
      return this.jwksCache.keys;
    }
    const metadata = await this.metadata();
    const response = await fetch(metadata.jwks_uri);
    if (!response.ok)
      throw new UnauthorizedException("OIDC signing keys unavailable");
    const {keys} = (await response.json()) as {keys: JsonWebKey[]};
    this.jwksCache = {keys, expiresAt: Date.now() + 5 * 60 * 1000};
    return keys;
  }

  private async verifyJwt(
    token: string,
    audience: string,
    expectedNonce?: string,
    allowMissingSubject = false,
  ): Promise<TokenClaims> {
    const parts = token.split(".");
    if (parts.length !== 3)
      throw new UnauthorizedException("Malformed OIDC token");
    const header = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8"),
    ) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== "RS256" || !header.kid) {
      throw new UnauthorizedException("Unsupported OIDC token algorithm");
    }
    const jwk = (await this.jwks()).find((key) => key.kid === header.kid);
    if (!jwk) {
      this.jwksCache = undefined;
      throw new UnauthorizedException("Unknown OIDC signing key");
    }
    const valid = verify(
      "RSA-SHA256",
      Buffer.from(`${parts[0]}.${parts[1]}`),
      createPublicKey({key: jwk, format: "jwk"}),
      Buffer.from(parts[2], "base64url"),
    );
    if (!valid) throw new UnauthorizedException("Invalid OIDC token signature");

    const claims = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8"),
    ) as TokenClaims;
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== this.issuer)
      throw new UnauthorizedException(
        `OIDC token issuer is invalid (expected=${this.issuer}, actual=${claims.iss ?? "missing"})`,
      );
    if (!audiences.includes(audience))
      throw new UnauthorizedException(
        `OIDC token audience is invalid (expected=${audience}, actual=${audiences.filter(Boolean).join(",") || "missing"})`,
      );
    if (claims.exp <= Math.floor(Date.now() / 1000))
      throw new UnauthorizedException(
        `OIDC token is expired (expected audience=${audience})`,
      );
    if (!claims.sub && !allowMissingSubject)
      throw new UnauthorizedException(
        `OIDC token subject is missing (expected audience=${audience})`,
      );
    if (expectedNonce !== undefined && claims.nonce !== expectedNonce)
      throw new UnauthorizedException(
        `OIDC token nonce is invalid (expected audience=${audience})`,
      );
    if (
      expectedNonce !== undefined &&
      audiences.length > 1 &&
      claims.azp !== audience
    ) {
      throw new UnauthorizedException("OIDC authorized party is invalid");
    }
    return claims;
  }

  private safeReturnTo(value?: string): string {
    return safeInternalPath(value);
  }

  async beginLogin(
    returnTo?: string,
    silent = false,
    purpose: "login" | "reactivate" = "login",
    forceLogin = false,
  ): Promise<{location: string; cookies: string[]}> {
    const state = this.randomUrlSafe();
    const {verifier, challenge} = createPkcePair();
    const nonce = this.randomUrlSafe();
    const transaction = await this.authTransactions.save(
      this.authTransactions.create({
        stateHash: this.hash(state),
        nonce,
        codeVerifier: verifier,
        returnTo: this.safeReturnTo(returnTo),
        purpose,
        expiresAt: new Date(Date.now() + AUTH_TRANSACTION_TTL_MS),
      }),
    );
    const metadata = await this.metadata();
    const url = new URL(metadata.authorization_endpoint);
    url.searchParams.set("client_id", this.clientId);
    url.searchParams.set("redirect_uri", this.callbackUrl);
    url.searchParams.set("response_type", "code");
    url.searchParams.set(
      "scope",
      "openid profile email roles mercury-api-audience",
    );
    url.searchParams.set("state", state);
    url.searchParams.set("nonce", nonce);
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    if (silent) url.searchParams.set("prompt", "none");
    // 관리자 콘솔에서 일반 계정 세션을 관리자 계정으로 바꿀 때 Keycloak 로그인 화면을 강제한다.
    else if (forceLogin) url.searchParams.set("prompt", "login");
    return {
      location: url.toString(),
      cookies: [
        this.cookie(this.cookieNames.transaction, transaction.id, {
          maxAge: AUTH_TRANSACTION_TTL_MS / 1000,
        }),
        ...(silent
          ? [
              this.cookie(this.cookieNames.attempt, "1", {
                maxAge: 60,
                httpOnly: false,
              }),
            ]
          : []),
      ],
    };
  }

  /** 휴면 계정만 명시적으로 시작할 수 있는 Poo Diary 전용 재활성화 OIDC 흐름. */
  async beginDormantReactivation(
    returnTo?: string,
  ): Promise<{location: string; cookies: string[]}> {
    return this.beginLogin(returnTo, false, "reactivate");
  }

  private async exchangeToken(params: URLSearchParams): Promise<TokenResponse> {
    const metadata = await this.metadata();
    params.set("client_id", this.clientId);
    const clientSecret = this.config.get<string>("OIDC_CLIENT_SECRET");
    if (clientSecret) params.set("client_secret", clientSecret);
    const response = await fetch(metadata.token_endpoint, {
      method: "POST",
      headers: {"content-type": "application/x-www-form-urlencoded"},
      body: params,
    });
    if (!response.ok) {
      throw new UnauthorizedException(
        `OIDC token exchange failed (${response.status})`,
      );
    }
    return (await response.json()) as TokenResponse;
  }

  private async syncMercuryUser(claims: TokenClaims): Promise<void> {
    await this.mercuryUsers.upsert(
      {
        id: claims.sub,
        email: claims.email ?? null,
        displayName: claims.name ?? claims.preferred_username ?? null,
        roles: [
          ...(claims.realm_access?.roles ?? []),
          ...(claims.resource_access?.[this.clientId]?.roles ?? []),
        ],
      },
      ["id"],
    );
  }

  private requirePlatformRole(claims: TokenClaims): void {
    const roles = claims.realm_access?.roles ?? [];
    if (
      !roles.some((role) => role === "mercury-user" || role === "mercury-admin")
    ) {
      throw new ForbiddenException("Mercury Lab 사용자 권한이 필요합니다.");
    }
  }

  private async createSession(tokens: TokenResponse, claims: TokenClaims) {
    const rawId = this.randomUrlSafe(48);
    const now = Date.now();
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(MercuryUserEntity, {
        where: {id: claims.sub},
        lock: {mode: "pessimistic_write"},
      });
      if (!user || user.accountStatus === "DORMANT") {
        throw new DormantAccountException();
      }
      await manager.insert(AppSessionEntity, {
        idHash: this.hash(rawId),
        mercuryUserId: claims.sub,
        accessTokenEncrypted: this.encrypt(tokens.access_token),
        refreshTokenEncrypted: this.encrypt(tokens.refresh_token),
        idTokenEncrypted: tokens.id_token
          ? this.encrypt(tokens.id_token)
          : null,
        accessTokenExpiresAt: new Date(now + tokens.expires_in * 1000),
        // Keycloak의 refresh_expires_in은 유휴 세션 정책에 따라 짧게 내려올 수
        // 있고, refresh할 때 다시 연장된다. 최초 응답값으로 앱 세션 자체를
        // 고정하면 토큰을 갱신할 기회 없이 로그아웃되므로 앱의 상한만 저장한다.
        expiresAt: new Date(now + this.sessionTtlSeconds * 1000),
        lastSeenAt: new Date(now),
      });
      await manager.update(
        MercuryUserEntity,
        {id: claims.sub},
        {lastActiveAt: new Date(now), lastAccessedAt: new Date(now)},
      );
      await manager.insert(AccountAccessLogEntity, {
        mercuryUserId: claims.sub,
        eventType: "login",
        createdAt: new Date(now),
      });
    });
    return rawId;
  }

  private async reactivateDormantAccount(mercuryUserId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(MercuryUserEntity, {
        where: {id: mercuryUserId},
        lock: {mode: "pessimistic_write"},
      });
      if (!user)
        throw new UnauthorizedException("사용자 정보를 찾을 수 없습니다.");
      if (user.accountStatus === "DORMANT") {
        user.accountStatus = "ACTIVE";
        user.dormantAt = null;
        await manager.save(user);
      }
    });
  }

  async completeLogin(
    request: FastifyRequest,
    code: string,
    state: string,
  ): Promise<{location: string; cookies: string[]}> {
    const cookies = this.parseCookies(request);
    const transactionId = cookies[this.cookieNames.transaction];
    if (!transactionId)
      throw new BadRequestException("Missing OIDC transaction");
    const transaction = await this.authTransactions.findOne({
      where: {id: transactionId},
    });
    if (
      !transaction ||
      transaction.expiresAt.getTime() <= Date.now() ||
      this.hash(state) !== transaction.stateHash
    ) {
      throw new BadRequestException("Expired or invalid OIDC state");
    }
    await this.authTransactions.delete({id: transaction.id});
    const tokens = await this.exchangeToken(
      new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: this.callbackUrl,
        code_verifier: transaction.codeVerifier,
      }),
    );
    if (!tokens.id_token || !tokens.refresh_token) {
      throw new UnauthorizedException(
        "OIDC response did not include required tokens",
      );
    }
    const idClaims = await this.verifyJwt(
      tokens.id_token,
      this.clientId,
      transaction.nonce,
    );
    const accessClaims = await this.verifyJwt(
      tokens.access_token,
      "mercury-api",
      undefined,
      true,
    );
    if (accessClaims.sub && accessClaims.sub !== idClaims.sub) {
      throw new UnauthorizedException("OIDC token subjects do not match");
    }
    if (idClaims.email_verified !== true) {
      throw new UnauthorizedException(
        "이메일 인증이 완료된 Mercury 계정이 필요합니다.",
      );
    }
    this.requirePlatformRole(accessClaims);
    await this.mercuryIdentity.sync(tokens.access_token);
    await this.syncMercuryUser({
      ...idClaims,
      realm_access: accessClaims.realm_access,
      resource_access: accessClaims.resource_access,
    });

    if (transaction.purpose === "reactivate") {
      await this.reactivateDormantAccount(idClaims.sub);
    }
    const sessionId = await this.createSession(tokens, idClaims);
    return {
      location: `/auth/oidc/complete?returnUrl=${encodeURIComponent(
        transaction.returnTo,
      )}`,
      cookies: [
        this.cookie(this.cookieNames.session, sessionId, {
          maxAge: this.sessionTtlSeconds,
        }),
        this.cookie(this.cookieNames.ssoHint, "1", {
          maxAge: SSO_HINT_TTL_SECONDS,
          httpOnly: false,
        }),
        this.clearCookie(this.cookieNames.transaction),
        this.clearCookie(this.cookieNames.attempt),
        this.clearCookie(this.cookieNames.dormant),
      ],
    };
  }

  private refreshSession(
    idHash: string,
    rejectedToken?: string,
    timing?: AuthTiming,
  ): Promise<AppSessionEntity | null> {
    return this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(AppSessionEntity);
      const snapshot = await repo.findOne({where: {idHash}});
      if (!snapshot) return null;
      const user = await measureAuth(timing, "refreshUserLockMs", () =>
        manager.findOne(MercuryUserEntity, {
          where: {id: snapshot.mercuryUserId},
          lock: {mode: "pessimistic_write"},
        }),
      );
      if (!user || user.accountStatus === "DORMANT") return null;
      const session = await measureAuth(timing, "refreshSessionLockMs", () =>
        repo.findOne({
          where: {idHash},
          lock: {mode: "pessimistic_write"},
        }),
      );
      if (!session || session.expiresAt.getTime() <= Date.now()) return null;
      if (
        session.accessTokenExpiresAt.getTime() > Date.now() + 30_000 &&
        session.accessTokenEncrypted !== rejectedToken
      )
        return session;
      try {
        const tokens = await measureAuth(timing, "exchangeTokenMs", () =>
          this.exchangeToken(
            new URLSearchParams({
              grant_type: "refresh_token",
              refresh_token: this.decrypt(session.refreshTokenEncrypted),
            }),
          ),
        );
        const claims = await this.verifyJwt(
          tokens.access_token,
          "mercury-api",
          undefined,
          true,
        );
        if (claims.sub && claims.sub !== session.mercuryUserId) return null;
        this.requirePlatformRole(claims);
        session.accessTokenEncrypted = this.encrypt(tokens.access_token);
        session.refreshTokenEncrypted = this.encrypt(tokens.refresh_token);
        if (tokens.id_token)
          session.idTokenEncrypted = this.encrypt(tokens.id_token);
        session.accessTokenExpiresAt = new Date(
          Date.now() + tokens.expires_in * 1000,
        );
        if (session.expiresAt.getTime() <= Date.now()) return null;
        session.lastSeenAt = new Date();
        await repo.save(session);
        if (timing) timing.didRefresh = true;
        return session;
      } catch {
        if (rejectedToken === undefined) await repo.delete({idHash});
        return null;
      }
    });
  }

  async resolvePrincipal(
    request: FastifyRequest,
    timing?: AuthTiming,
  ): Promise<AuthPrincipal | null> {
    const session = await this.resolveSession(request, true, timing);
    return session ? {mercuryUserId: session.mercuryUserId} : null;
  }

  /**
   * 푸 다이어리 관리자 콘솔 접근 여부를 판정한다.
   * 앱 세션의 현재 Access Token을 Keycloak JWKS로 검증하고,
   * realm_access.roles에 mercury-admin이 있을 때만 관리자로 인정한다.
   * 역할이 회수되면 다음 토큰 갱신부터 관리자 권한이 사라진다.
   */
  async resolveAdmin(request: FastifyRequest): Promise<AdminAccess> {
    const session = await this.resolveSession(request);
    if (!session) return {authenticated: false, admin: false};
    const user = await this.mercuryUsers.findOne({
      where: {id: session.mercuryUserId},
    });
    const principal = {
      mercuryUserId: session.mercuryUserId,
      email: user?.email ?? null,
      displayName: user?.displayName ?? null,
    };
    try {
      const accessToken = this.decrypt(session.accessTokenEncrypted);
      const claims = await this.verifyJwt(
        accessToken,
        "mercury-api",
        undefined,
        true,
      );
      if (!hasMercuryAdminRole(claims)) {
        return {authenticated: true, admin: false, principal};
      }
      return {authenticated: true, admin: true, principal, accessToken};
    } catch {
      // 토큰을 검증할 수 없으면 관리자로 인정하지 않는다.
      return {authenticated: true, admin: false, principal};
    }
  }

  // 휴면 전환과 세션 삭제는 한 트랜잭션이므로, 한 SELECT의 스냅샷에서 둘 다 확인한다.
  private findActiveSession(idHash: string) {
    return this.sessions.createQueryBuilder("session")
      .innerJoin("session.mercuryUser", "account")
      .where("session.idHash = :idHash", {idHash})
      .andWhere("account.accountStatus = :status", {status: "ACTIVE"})
      .getOne();
  }

  // 휴면 판정은 lastAccessedAt을 사용한다. 세션 활동 기록 실패는 인증에 영향을 주지 않는다.
  private async touchLastSeen(session: AppSessionEntity, now: number) {
    const {idHash, lastSeenAt} = session;
    const threshold = new Date(now - LAST_SEEN_INTERVAL_MS);
    if (lastSeenAt && lastSeenAt > threshold) return;
    if (this.pendingTouches.has(idHash)) return;
    this.pendingTouches.add(idHash);
    try {
      await this.sessions.createQueryBuilder()
        .update(AppSessionEntity)
        .set({lastSeenAt: new Date(now)})
        .where('"idHash" = :idHash', {idHash})
        .andWhere('("lastSeenAt" IS NULL OR "lastSeenAt" <= :threshold)', {threshold})
        .execute();
    } catch {
      // 다음 요청에서 재시도한다. 쿼리 오류에는 세션 식별자가 포함될 수 있다.
      console.warn("[auth] lastSeenAt update failed");
    } finally {
      this.pendingTouches.delete(idHash);
    }
  }

  private async resolveSession(
    request: FastifyRequest,
    refreshIfNeeded = true,
    timing?: AuthTiming,
  ) {
    const rawSessionId = this.parseCookies(request)[this.cookieNames.session];
    if (!rawSessionId) return null;
    const session = await measureAuth(timing, "sessionLookupMs", () =>
      this.findActiveSession(this.hash(rawSessionId)),
    );
    const now = Date.now();
    if (!session || session.expiresAt.getTime() <= now) return null;
    if (refreshIfNeeded && session.accessTokenExpiresAt.getTime() <= now + 30_000) {
      return measureAuth(timing, "refreshMs", () =>
        this.refreshSession(session.idHash, undefined, timing),
      );
    }
    void this.touchLastSeen(session, now);
    return session;
  }

  async reportPresence(request: FastifyRequest, timeZone: string) {
    try {
      const session = await this.resolveSession(request, false);
      if (!session) return;
      const token = session.accessTokenEncrypted;
      if (session.accessTokenExpiresAt.getTime() > Date.now()) {
        const status = await this.mercuryIdentity.reportPresence(
          this.decrypt(token),
          timeZone,
        );
        if (status !== 401) return;
      }
      const refreshed = await this.refreshSession(session.idHash, token);
      if (refreshed && refreshed.accessTokenExpiresAt.getTime() > Date.now()) {
        await this.mercuryIdentity.reportPresence(
          this.decrypt(refreshed.accessTokenEncrypted),
          timeZone,
        );
      }
    } catch {
      // Presence is best effort and must not affect the application session.
    }
  }

  /** 앱이 실제로 열렸을 때만 호출한다. 토큰 갱신·백그라운드 API 요청에는 사용하지 않는다. */
  async recordAppAccess(
    principal: AuthPrincipal,
  ): Promise<{recorded: boolean}> {
    const accessedAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(MercuryUserEntity, {
        where: {id: principal.mercuryUserId},
        lock: {mode: "pessimistic_write"},
      });
      if (!user || user.accountStatus === "DORMANT")
        throw new DormantAccountException();
      await manager.update(
        MercuryUserEntity,
        {id: user.id},
        {lastActiveAt: accessedAt, lastAccessedAt: accessedAt},
      );
      await manager.insert(AccountAccessLogEntity, {
        mercuryUserId: user.id,
        eventType: "access",
        createdAt: accessedAt,
      });
    });
    return {recorded: true};
  }

  async status(request: FastifyRequest) {
    const principal = await this.resolvePrincipal(request);
    const cookies = this.parseCookies(request);
    return {
      authenticated: Boolean(principal),
      mode: principal ? "mercury" : "none",
      mercuryUserId: principal?.mercuryUserId,
      shouldAttemptSso:
        !principal &&
        cookies[this.cookieNames.ssoHint] === "1" &&
        cookies[this.cookieNames.logout] !== "1" &&
        cookies[this.cookieNames.dormant] !== "1" &&
        cookies[this.cookieNames.attempt] !== "1",
    };
  }

  async currentUser(request: FastifyRequest) {
    const principal = await this.resolvePrincipal(request);
    if (!principal) throw new UnauthorizedException("로그인이 필요합니다.");
    const user = await this.mercuryUsers.findOne({
      where: {id: principal.mercuryUserId},
    });
    if (!user)
      throw new UnauthorizedException("사용자 정보를 찾을 수 없습니다.");
    return {
      mode: "mercury" as const,
      sub: user.id,
      email: user.email,
      name: user.displayName,
      roles: user.roles,
      goalMode: user.goalMode,
      cycleEnabled: user.cycleEnabled,
      heightCm: user.heightCm,
      gender: user.gender,
    };
  }

  async updateProfile(request: FastifyRequest, preferences: Partial<ProfilePreferences>) {
    const principal = await this.resolvePrincipal(request);
    if (!principal) {
      throw new UnauthorizedException("로그인이 필요합니다.");
    }
    const changes = Object.fromEntries(
      Object.entries(preferences).filter(([, value]) => value !== undefined),
    ) as Partial<ProfilePreferences>;
    if (Object.keys(changes).length === 0) {
      throw new BadRequestException("변경할 프로필 설정을 보내 주세요.");
    }
    const {raw} = await this.mercuryUsers.createQueryBuilder()
      .update()
      .set(changes)
      .where({id: principal.mercuryUserId, accountStatus: "ACTIVE"})
      .returning(["goalMode", "cycleEnabled", "heightCm", "gender"])
      .execute();
    const updated = (raw as ProfilePreferences[])[0];
    if (!updated) throw new UnauthorizedException("사용자 정보를 찾을 수 없습니다.");
    return updated;
  }

  /**
   * 푸 다이어리 앱 계정(mercury_user)과 그 계정의 모든 기록을 영구 삭제한다.
   * Mercury Lab 통합계정(Keycloak)과 다른 서비스의 데이터는 건드리지 않으므로
   * Keycloak 로그아웃(end_session)은 호출하지 않고 앱 세션 쿠키만 만료한다.
   */
  async deleteAccount(
    request: FastifyRequest,
  ): Promise<{deleted: true; cookies: string[]}> {
    const principal = await this.resolvePrincipal(request);
    if (!principal) {
      throw new UnauthorizedException("로그인이 필요합니다.");
    }
    const mercuryUserId = principal.mercuryUserId;
    await this.dataSource.transaction(async (manager) => {
      // 휴면 전환·접속 기록과 같은 순서로 계정 행을 잠가 동시 변경을 막는다.
      const user = await manager.findOne(MercuryUserEntity, {
        where: {id: mercuryUserId},
        lock: {mode: "pessimistic_write"},
      });
      if (!user) {
        throw new UnauthorizedException("사용자 정보를 찾을 수 없습니다.");
      }
      const links = await manager.query<{legacy_device_user_id: string}[]>(
        `SELECT "legacy_device_user_id" FROM "account_link" WHERE "mercury_user_id" = $1`,
        [mercuryUserId],
      );
      await deletePooDiaryAccountData(
        manager,
        mercuryUserId,
        links.map((link) => link.legacy_device_user_id),
      );
    });
    return {
      deleted: true,
      cookies: [
        this.clearCookie(this.cookieNames.session),
        this.clearCookie(this.cookieNames.transaction),
        this.clearCookie(this.cookieNames.attempt),
        this.clearCookie(this.cookieNames.ssoHint),
        this.clearCookie(this.cookieNames.dormant),
        // 다른 Mercury Lab 서비스의 로그인은 유지하되, 푸 다이어리가 곧바로
        // 조용한 SSO로 다시 로그인해 새 계정을 만들지 않도록 짧게 막는다.
        this.cookie(this.cookieNames.logout, "1", {
          maxAge: 300,
          httpOnly: false,
        }),
      ],
    };
  }

  async logout(
    request: FastifyRequest,
  ): Promise<{location: string; cookies: string[]}> {
    const cookies = this.parseCookies(request);
    const rawSessionId = cookies[this.cookieNames.session];
    let idTokenHint: string | undefined;
    if (rawSessionId) {
      try {
        const session = await this.sessions.findOne({
          where: {idHash: this.hash(rawSessionId)},
        });
        if (session) {
          try {
            if (session.idTokenEncrypted) {
              idTokenHint = this.decrypt(session.idTokenEncrypted);
            }
          } catch {
            idTokenHint = undefined;
          }
          await this.sessions.delete({idHash: session.idHash});
        }
      } catch {
        idTokenHint = undefined;
      }
    }
    let location = this.postLogoutRedirectUrl;
    try {
      const metadata = await this.metadata();
      const logout = new URL(metadata.end_session_endpoint);
      logout.searchParams.set("client_id", this.clientId);
      logout.searchParams.set(
        "post_logout_redirect_uri",
        this.postLogoutRedirectUrl,
      );
      if (idTokenHint) logout.searchParams.set("id_token_hint", idTokenHint);
      location = logout.toString();
    } catch {
      // 로컬 세션 및 쿠키 삭제는 OIDC 서버 장애와 무관하게 완료한다.
    }
    return {
      location,
      cookies: [
        this.clearCookie(this.cookieNames.session),
        this.clearCookie(this.cookieNames.transaction),
        this.clearCookie(this.cookieNames.attempt),
        this.clearCookie(this.cookieNames.ssoHint),
        this.cookie(this.cookieNames.logout, "1", {
          maxAge: 300,
          httpOnly: false,
        }),
      ],
    };
  }
}
