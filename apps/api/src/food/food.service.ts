import {Injectable, NotFoundException} from "@nestjs/common";
import {InjectRepository} from "@nestjs/typeorm";
import {IsNull, Repository} from "typeorm";
import {randomUUID} from "crypto";
import type {RecordDateRange} from "@poo-diary/shared";
import type {AuthPrincipal} from "../auth/auth.types";
import {recordedAtRange} from "../common/record-date-range";
import {CreateFoodEntryDto} from "./dto/create-food-entry.dto";
import {UpdateFoodEntryDto} from "./dto/update-food-entry.dto";
import {UpdateFoodGroupDto} from "./dto/update-food-group.dto";
import {FoodEntryEntity} from "./food.entity";
import {SuggestionsService} from "../suggestions/suggestions.service";
@Injectable()
export class FoodService {
  constructor(
    @InjectRepository(FoodEntryEntity)
    private readonly foods: Repository<FoodEntryEntity>,
    private readonly suggestionsService: SuggestionsService,
  ) {}
  private static readonly LEGACY_TAG_MENU = "기존 식단 태그";
  private where(p: AuthPrincipal) {
    return p.kind === "mercury"
      ? {mercuryUserId: p.mercuryUserId}
      : {userId: p.legacyDeviceUserId, mercuryUserId: IsNull()};
  }
  private owner(p: AuthPrincipal) {
    return p.kind === "mercury"
      ? {userId: null, mercuryUserId: p.mercuryUserId}
      : {userId: p.legacyDeviceUserId, mercuryUserId: null};
  }
  private menusFrom(value: string) {
    return [
      ...new Set(
        value
          .split(/[,，]/)
          .map((menu) => menu.trim())
          .filter(Boolean),
      ),
    ];
  }
  private async entryOrThrow(p: AuthPrincipal, id: string) {
    const entry = await this.foods.findOne({where: {id, ...this.where(p)}});
    if (!entry) throw new NotFoundException("식단 기록을 찾을 수 없습니다.");
    return entry;
  }
  async all(p: AuthPrincipal, range: RecordDateRange = {}) {
    const recordedAt = recordedAtRange(range);
    return this.foods.find({
      where: {...this.where(p), ...(recordedAt && {recordedAt})},
      order: {recordedAt: "DESC"},
    });
  }
  private legacyTagsAt(p: AuthPrincipal, recordedAt: Date) {
    return this.foods.find({
      where: {...this.where(p), menu: FoodService.LEGACY_TAG_MENU, recordedAt},
    });
  }
  async one(p: AuthPrincipal, id: string) {
    const entry = await this.entryOrThrow(p, id);
    const inherited = await this.legacyTagsAt(p, entry.recordedAt);
    entry.tags = [
      ...new Set([
        ...(entry.tags ?? []),
        ...inherited.flatMap((item) => item.tags ?? []),
      ]),
    ];
    return entry;
  }
  async create(p: AuthPrincipal, dto: CreateFoodEntryDto) {
    const menus = this.menusFrom(dto.menu);
    const recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : new Date();
    const mealGroupId = randomUUID();
    return this.foods.save(
      menus.map((menu) =>
        this.foods.create({
          ...this.owner(p),
          mealGroupId,
          menu,
          tags: dto.tags ?? [],
          recordedAt,
        }),
      ),
    );
  }
  async group(p: AuthPrincipal, id: string) {
    const entry = await this.entryOrThrow(p, id);
    const rows = entry.mealGroupId
      ? await this.foods.find({
          where: {...this.where(p), mealGroupId: entry.mealGroupId},
          order: {createdAt: "ASC"},
        })
      : [entry];
    const inherited = await this.legacyTagsAt(p, entry.recordedAt);
    return {
      id: entry.mealGroupId ?? entry.id,
      menus: [...new Set(rows.map((row) => row.menu))],
      tags: [
        ...new Set([
          ...rows.flatMap((row) => row.tags ?? []),
          ...inherited.flatMap((row) => row.tags ?? []),
        ]),
      ],
      recordedAt: entry.recordedAt,
    };
  }
  async updateGroup(p: AuthPrincipal, id: string, dto: UpdateFoodGroupDto) {
    const entry = await this.entryOrThrow(p, id);
    const rows = entry.mealGroupId
      ? await this.foods.find({
          where: {...this.where(p), mealGroupId: entry.mealGroupId},
        })
      : [entry];
    const menus = this.menusFrom(dto.menus.join(","));
    const mealGroupId = entry.mealGroupId ?? randomUUID();
    const recordedAt = dto.recordedAt
      ? new Date(dto.recordedAt)
      : entry.recordedAt;
    const tags = dto.tags ?? entry.tags ?? [];
    return this.foods.manager.transaction(async (manager) => {
      await manager.remove(FoodEntryEntity, rows);
      const saved = await manager.save(
        FoodEntryEntity,
        menus.map((menu) =>
          manager.create(FoodEntryEntity, {
            ...this.owner(p),
            mealGroupId,
            menu,
            tags,
            recordedAt,
          }),
        ),
      );
      const legacyRows = await this.legacyTagsAt(p, entry.recordedAt);
      if (legacyRows.length) await manager.remove(FoodEntryEntity, legacyRows);
      return saved;
    });
  }
  async removeGroup(p: AuthPrincipal, id: string) {
    const entry = await this.entryOrThrow(p, id);
    const rows = entry.mealGroupId
      ? await this.foods.find({
          where: {...this.where(p), mealGroupId: entry.mealGroupId},
        })
      : [entry];
    const legacyRows = await this.legacyTagsAt(p, entry.recordedAt);
    await this.foods.manager.transaction(async (manager) => {
      await manager.remove(FoodEntryEntity, rows);
      if (legacyRows.length) await manager.remove(FoodEntryEntity, legacyRows);
    });
  }
  async update(p: AuthPrincipal, id: string, dto: UpdateFoodEntryDto) {
    const entry = await this.one(p, id);
    const originalRecordedAt = entry.recordedAt;
    if (dto.menu !== undefined) entry.menu = dto.menu.trim();
    if (dto.tags !== undefined) entry.tags = dto.tags;
    if (dto.recordedAt !== undefined)
      entry.recordedAt = new Date(dto.recordedAt);
    const saved = await this.foods.save(entry);
    const legacyRows = await this.legacyTagsAt(p, originalRecordedAt);
    const staleRows = legacyRows.filter((item) => item.id !== saved.id);
    if (staleRows.length) await this.foods.remove(staleRows);
    return saved;
  }
  async remove(p: AuthPrincipal, id: string) {
    await this.foods.remove(await this.one(p, id));
  }
  async suggestions(p: AuthPrincipal, query: string) {
    if (query.trim().length < 2) return [];
    const rows = await this.foods.find({
      where: this.where(p),
      order: {recordedAt: "DESC"},
      take: 100,
    });
    const hiddenKeys = await this.suggestionsService.hiddenKeys(p, "food");
    return [
      ...new Set(
        rows
          .map((row) => row.menu)
          .filter(
            (menu) =>
              menu.startsWith(query.trim()) &&
              !hiddenKeys.has(menu.trim().toLowerCase()),
          ),
      ),
    ].slice(0, 6);
  }
}
