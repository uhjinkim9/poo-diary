import {Injectable} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {DataSource} from "typeorm";
import {AppSessionEntity, MercuryUserEntity} from "../auth/auth.entities";

const DORMANCY_MS = 365 * 24 * 60 * 60 * 1000;

@Injectable()
export class DormancyService {
  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  private get enabled() {
    return this.config.get<string>("DORMANCY_ENABLED", "false") === "true";
  }

  /**
   * Poo Diary 내부 계정만 휴면 전환한다. Keycloak/Mercury Identity는 호출하지 않는다.
   * 후보 조회와 실제 전환 사이에 계정 행 잠금으로 최신 접속·상태를 재검증한다.
   */
  async run(now = new Date()) {
    if (!this.enabled) return {enabled: false, checked: 0, transitioned: 0};
    const cutoff = new Date(now.getTime() - DORMANCY_MS);
    const candidates = await this.dataSource.query<{id: string}[]>(
      `SELECT mercury_user_id AS id
         FROM mercury_user
        WHERE "accountStatus" = 'ACTIVE'
          AND "lastAccessedAt" IS NOT NULL
          AND "lastAccessedAt" <= $1::timestamptz`,
      [cutoff.toISOString()],
    );

    let transitioned = 0;
    for (const candidate of candidates) {
      if (await this.transitionIfStillInactive(candidate.id, cutoff, now)) {
        transitioned += 1;
      }
    }
    return {
      enabled: true,
      cutoff: cutoff.toISOString(),
      checked: candidates.length,
      transitioned,
    };
  }

  private async transitionIfStillInactive(
    mercuryUserId: string,
    cutoff: Date,
    transitionedAt: Date,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(MercuryUserEntity, {
        where: {id: mercuryUserId},
        lock: {mode: "pessimistic_write"},
      });
      // 이 잠금은 실제 앱 진입 이벤트 기록과 같은 순서다. 따라서 막 접속한 계정은 전환되지 않는다.
      if (
        !user ||
        user.accountStatus !== "ACTIVE" ||
        !user.lastAccessedAt ||
        user.lastAccessedAt.getTime() > cutoff.getTime()
      ) {
        return false;
      }

      await manager.delete(AppSessionEntity, {mercuryUserId: user.id});
      user.accountStatus = "DORMANT";
      user.dormantAt = transitionedAt;
      await manager.save(user);
      return true;
    });
  }
}
