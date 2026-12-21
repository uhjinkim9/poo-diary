import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import type { HiddenSuggestions, SuggestionScope } from "@poo-diary/shared";
import { IsNull, Repository } from "typeorm";
import type { AuthPrincipal } from "../auth/auth.types";
import { SuggestionHideEntity } from "./suggestion-hide.entity";

@Injectable()
export class SuggestionsService {
  constructor(
    @InjectRepository(SuggestionHideEntity)
    private readonly hides: Repository<SuggestionHideEntity>,
  ) {}

  /** 화면에서 보이던 항목과 비교할 때는 앞뒤 공백·대소문자만 무시한다. */
  private key(label: string) {
    return label.trim().toLowerCase();
  }

  /** 기존 행 조회는 기기 계정의 NULL 비교가 필요하다. */
  private where(principal: AuthPrincipal) {
    return principal.kind === "mercury"
      ? { mercuryUserId: principal.mercuryUserId }
      : { userId: principal.legacyDeviceUserId, mercuryUserId: IsNull() };
  }

  /** 새 행 저장에 쓰는 실제 컬럼 값이다. */
  private owner(principal: AuthPrincipal) {
    return principal.kind === "mercury"
      ? { userId: null, mercuryUserId: principal.mercuryUserId }
      : { userId: principal.legacyDeviceUserId, mercuryUserId: null };
  }

  private rows(principal: AuthPrincipal, scope?: SuggestionScope) {
    return this.hides.find({
      where: scope ? { ...this.where(principal), scope } : this.where(principal),
      order: { createdAt: "ASC" },
    });
  }

  /** 화면에서 숨긴 자동완성 후보를 종류별로 돌려준다. */
  async hidden(principal: AuthPrincipal): Promise<HiddenSuggestions> {
    const rows = await this.rows(principal);
    return {
      food: rows.filter((row) => row.scope === "food").map((row) => row.label),
      exercise: rows
        .filter((row) => row.scope === "exercise")
        .map((row) => row.label),
      gym: rows.filter((row) => row.scope === "gym").map((row) => row.label),
    };
  }

  /** 서버가 자동완성을 만들 때 바로 걸러내는 데 쓰는 비교용 키. */
  async hiddenKeys(principal: AuthPrincipal, scope: SuggestionScope) {
    const rows = await this.rows(principal, scope);
    return new Set(rows.map((row) => row.labelKey));
  }

  /** 기록은 그대로 두고 자동완성 후보에서만 뺀다. 같은 항목을 다시 눌러도 한 줄만 남는다. */
  async hide(principal: AuthPrincipal, scope: SuggestionScope, label: string) {
    const labelKey = this.key(label);
    if (!labelKey) return;
    await this.hides
      .createQueryBuilder()
      .insert()
      .values({
        ...this.owner(principal),
        scope,
        label: label.trim(),
        labelKey,
      })
      .orIgnore()
      .execute();
  }

  /** 숨김을 풀면 자동완성 후보로 다시 돌아온다. */
  async restore(principal: AuthPrincipal, scope: SuggestionScope, label: string) {
    const labelKey = this.key(label);
    if (!labelKey) return;
    const rows = await this.hides.find({
      where: { ...this.where(principal), scope, labelKey },
    });
    if (rows.length) await this.hides.remove(rows);
  }
}
