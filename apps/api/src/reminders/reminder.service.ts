import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {InjectRepository} from "@nestjs/typeorm";
import {createCipheriv, createDecipheriv, randomBytes} from "crypto";
import {IsNull, Repository} from "typeorm";
import type {AuthPrincipal} from "../auth/auth.types";
import {MercuryUserEntity} from "../auth/auth.entities";
import {MenstrualCycleEntity} from "../cycle/menstrual-cycle.entity";
import {UpdateDiscordReminderDto} from "./dto/update-discord-reminder.dto";
import {
  DiscordReminderDeliveryEntity,
  DiscordReminderSettingEntity,
} from "./reminder.entities";

type Owner = {userId: string | null; mercuryUserId: string | null};
type Config = {
  enabled: boolean;
  webhookConfigured: boolean;
  menstrualEnabled: boolean;
};

@Injectable()
export class ReminderService {
  private readonly logger = new Logger(ReminderService.name);
  constructor(
    private readonly config: ConfigService,
    @InjectRepository(DiscordReminderSettingEntity)
    private readonly settings: Repository<DiscordReminderSettingEntity>,
    @InjectRepository(DiscordReminderDeliveryEntity)
    private readonly deliveries: Repository<DiscordReminderDeliveryEntity>,
    @InjectRepository(MenstrualCycleEntity)
    private readonly cycles: Repository<MenstrualCycleEntity>,
  ) {}

  private get enabled() {
    return (
      this.config.get<string>("DISCORD_REMINDERS_ENABLED", "false") === "true"
    );
  }
  private owner(principal: AuthPrincipal): Owner {
    return principal.kind === "mercury"
      ? {userId: null, mercuryUserId: principal.mercuryUserId}
      : {userId: principal.legacyDeviceUserId, mercuryUserId: null};
  }
  private where(principal: AuthPrincipal) {
    return principal.kind === "mercury"
      ? {mercuryUserId: principal.mercuryUserId}
      : {userId: principal.legacyDeviceUserId, mercuryUserId: IsNull()};
  }

  private cycleEnabled(principal: AuthPrincipal): Promise<boolean> {
    if (principal.kind !== "mercury") return Promise.resolve(true);
    return this.settings.manager.existsBy(MercuryUserEntity, {
      id: principal.mercuryUserId,
      cycleEnabled: true,
    });
  }
  private toConfig(setting?: DiscordReminderSettingEntity | null): Config {
    return {
      enabled: this.enabled,
      webhookConfigured: Boolean(setting?.webhookCiphertext),
      menstrualEnabled: setting?.menstrualEnabled ?? false,
    };
  }

  private encryptionKey(): Buffer {
    const raw = this.config.get<string>("DISCORD_WEBHOOK_ENCRYPTION_KEY");
    if (!raw)
      throw new ServiceUnavailableException(
        "Discord webhook encryption key is not configured",
      );
    const key = Buffer.from(raw, "base64");
    if (key.length !== 32)
      throw new ServiceUnavailableException(
        "Discord webhook encryption key is invalid",
      );
    return key;
  }

  private assertDiscordWebhook(value: string) {
    const url = new URL(value);
    if (
      !/^(discord\.com|(?:canary|ptb)\.discord\.com|discordapp\.com)$/.test(
        url.hostname,
      ) ||
      !url.pathname.startsWith("/api/webhooks/")
    ) {
      throw new BadRequestException(
        "Discord Incoming Webhook URL만 사용할 수 있어요.",
      );
    }
  }

  private encrypt(value: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.encryptionKey(), iv);
    const ciphertext = Buffer.concat([
      cipher.update(value, "utf8"),
      cipher.final(),
    ]);
    return {
      webhookCiphertext: ciphertext.toString("base64"),
      webhookIv: iv.toString("base64"),
      webhookAuthTag: cipher.getAuthTag().toString("base64"),
    };
  }
  private decrypt(setting: DiscordReminderSettingEntity) {
    if (
      !setting.webhookCiphertext ||
      !setting.webhookIv ||
      !setting.webhookAuthTag
    )
      return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      this.encryptionKey(),
      Buffer.from(setting.webhookIv, "base64"),
    );
    decipher.setAuthTag(Buffer.from(setting.webhookAuthTag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(setting.webhookCiphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  }

  async getConfig(principal: AuthPrincipal): Promise<Config> {
    return this.toConfig(
      await this.settings.findOne({where: this.where(principal)}),
    );
  }
  async update(
    principal: AuthPrincipal,
    dto: UpdateDiscordReminderDto,
  ): Promise<Config> {
    const existing = await this.settings.findOne({
      where: this.where(principal),
    });
    if (dto.webhookUrl) this.assertDiscordWebhook(dto.webhookUrl);
    const saved = await this.settings.save(
      this.settings.create({
        ...(existing ?? this.owner(principal)),
        ...existing,
        ...(dto.webhookUrl ? this.encrypt(dto.webhookUrl) : {}),
        menstrualEnabled:
          dto.menstrualEnabled ?? existing?.menstrualEnabled ?? false,
      }),
    );
    return this.toConfig(saved);
  }
  async test(principal: AuthPrincipal) {
    return this.send(
      principal,
      "test",
      "🧪 Poo Diary 테스트 알림",
      "Discord 리마인더 연결이 정상이에요.",
      `test:${Date.now()}`,
    );
  }

  /** 기록 저장 흐름을 방해하지 않는 월경 시작 이벤트 알림이다. */
  async notifyMenstrualStarted(
    principal: AuthPrincipal,
    startedAt: string,
  ): Promise<void> {
    const setting = await this.settings.findOne({where: this.where(principal)});
    if (!setting?.menstrualEnabled || !(await this.cycleEnabled(principal)))
      return;
    try {
      await this.send(
        principal,
        "menstrual-start",
        "🌷 월경 시작 기록",
        `${startedAt.replace(/-/g, ".")}에 월경 시작을 기록했어요. 오늘은 몸을 조금 더 다정하게 살펴봐요.`,
        `menstrual-start:${setting.id}:${startedAt}`,
      );
    } catch (error) {
      this.logger.warn(
        `Menstrual start Discord reminder failed: ${String(error)}`,
      );
    }
  }

  /** 진행 중이던 월경 기록이 종료될 때만 보내는 이벤트 알림이다. */
  async notifyMenstrualEnded(
    principal: AuthPrincipal,
    cycleId: string,
    startedAt: string,
    endedAt: string,
  ): Promise<void> {
    const setting = await this.settings.findOne({where: this.where(principal)});
    if (!setting?.menstrualEnabled || !(await this.cycleEnabled(principal)))
      return;
    const days = this.diff(startedAt, endedAt) + 1;
    try {
      await this.send(
        principal,
        "menstrual-end",
        "🌼 월경 종료 기록",
        `${endedAt.replace(/-/g, ".")}에 월경 종료를 기록했어요. 이번 주기는 ${days}일간 기록되었어요. 수고했어요!`,
        `menstrual-end:${setting.id}:${cycleId}:${endedAt}`,
      );
    } catch (error) {
      this.logger.warn(
        `Menstrual end Discord reminder failed: ${String(error)}`,
      );
    }
  }

  private async send(
    principal: AuthPrincipal,
    type: string,
    title: string,
    body: string,
    idempotencyKey: string,
  ) {
    if (!this.enabled) return {sent: false, skipped: true};
    const setting = await this.settings.findOne({where: this.where(principal)});
    if (!setting) return {sent: false, skipped: true};
    try {
      await this.deliveries.insert({
        ...this.owner(principal),
        reminderType: type,
        idempotencyKey,
        status: "skipped",
        lastError: null,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error &&
        "code" in error &&
        error.code === "23505"
      )
        return {sent: false, skipped: true};
      throw error;
    }
    try {
      const webhook = this.decrypt(setting);
      if (!webhook) return {sent: false, skipped: true};
      const response = await fetch(webhook, {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({
          content: `${title}\n${body}`,
          allowed_mentions: {parse: []},
        }),
      });
      if (!response.ok)
        throw new Error(`Discord webhook returned ${response.status}`);
      await this.deliveries.update({idempotencyKey}, {status: "sent"});
      return {sent: true, skipped: false};
    } catch (error) {
      await this.deliveries.update(
        {idempotencyKey},
        {status: "failed", lastError: String(error).slice(0, 500)},
      );
      throw error;
    }
  }

  private koreaDate(now = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }
  private add(date: string, days: number) {
    const value = new Date(`${date}T00:00:00Z`);
    value.setUTCDate(value.getUTCDate() + days);
    return value.toISOString().slice(0, 10);
  }
  private diff(from: string, to: string) {
    return Math.round(
      (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
        86_400_000,
    );
  }

  async runScheduledReminders(now = new Date()) {
    const koreaHour = Number(
      new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Seoul",
        hour: "numeric",
        hourCycle: "h23",
      }).format(now),
    );
    if (!this.enabled || koreaHour !== 8) return {menstrual: 0, fertility: 0};
    const today = this.koreaDate(now);
    let menstrual = 0;
    let fertility = 0;
    const settings = await this.settings.find({
      where: {menstrualEnabled: true},
    });
    for (const setting of settings) {
      const principal: AuthPrincipal = setting.mercuryUserId
        ? {kind: "mercury", mercuryUserId: setting.mercuryUserId}
        : {kind: "legacy", legacyDeviceUserId: setting.userId!};
      if (!(await this.cycleEnabled(principal))) continue;
      const cycles = await this.cycles.find({
        where: this.where(principal),
        order: {startedAt: "ASC"},
      });
      const intervals = cycles
        .slice(1)
        .map((cycle, index) =>
          this.diff(cycles[index].startedAt, cycle.startedAt),
        )
        .filter((days) => days > 0 && days <= 90)
        .slice(-6);
      const average = intervals.length
        ? Math.round(
            intervals.reduce((sum, days) => sum + days, 0) / intervals.length,
          )
        : null;
      const latest = cycles.at(-1);
      if (!latest || !average) continue;
      const expected = this.add(latest.startedAt, average);
      const remaining = this.diff(today, expected);
      if ([7, 3, 0].includes(remaining)) {
        const label = remaining === 0 ? "오늘" : `${remaining}일 전`;
        const sent = await this.send(
          principal,
          "menstrual",
          "🌷 월경 예정 알림",
          `평균 주기 기준 다음 월경 예정일이 ${label}이에요. (${expected.replace(/-/g, ".")})`,
          `menstrual:${setting.id}:${expected}:${remaining}`,
        );
        menstrual += Number(sent.sent);
      }

      // 배란일은 다음 월경 예상일 14일 전, 가임기는 배란일 포함 직전 5일로 계산한다.
      const ovulation = this.add(expected, -14);
      const fertileStart = this.add(ovulation, -5);
      if (today === fertileStart) {
        const sent = await this.send(
          principal,
          "fertile-start",
          "🌿 가임기 시작 추정",
          `평균 주기 기준 가임기가 시작되는 날이에요. 배란일은 ${ovulation.replace(/-/g, ".")} 전후로 예상돼요.`,
          `fertile-start:${setting.id}:${expected}`,
        );
        fertility += Number(sent.sent);
      }
      if (today === ovulation) {
        const sent = await this.send(
          principal,
          "ovulation",
          "✨ 배란일 추정",
          "평균 주기 기준 오늘은 배란일 전후로 예상돼요. 몸의 변화는 개인차가 커요.",
          `ovulation:${setting.id}:${expected}`,
        );
        fertility += Number(sent.sent);
      }
    }
    this.logger.log(
      `Discord reminders complete: menstrual=${menstrual}, fertility=${fertility}`,
    );
    return {menstrual, fertility};
  }
}
