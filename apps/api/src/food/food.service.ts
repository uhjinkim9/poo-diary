import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";
import type { AuthPrincipal } from "../auth/auth.types";
import { CreateFoodEntryDto } from "./dto/create-food-entry.dto";
import { UpdateFoodEntryDto } from "./dto/update-food-entry.dto";
import { FoodEntryEntity } from "./food.entity";
@Injectable()
export class FoodService {
  constructor(@InjectRepository(FoodEntryEntity) private readonly foods: Repository<FoodEntryEntity>) {}
  private static readonly LEGACY_TAG_MENU = "기존 식단 태그";
  private where(p: AuthPrincipal) { return p.kind === "mercury" ? { mercuryUserId: p.mercuryUserId } : { userId: p.legacyDeviceUserId, mercuryUserId: IsNull() }; }
  private owner(p: AuthPrincipal) { return p.kind === "mercury" ? { userId: null, mercuryUserId: p.mercuryUserId } : { userId: p.legacyDeviceUserId, mercuryUserId: null }; }
  private menusFrom(value: string) {
    return [...new Set(value.split(/[,，]/).map((menu) => menu.trim()).filter(Boolean))];
  }
  async all(p: AuthPrincipal) { return this.foods.find({ where: this.where(p), order: { recordedAt: "DESC" } }); }
  private legacyTagsAt(p: AuthPrincipal, recordedAt: Date) { return this.foods.find({ where: { ...this.where(p), menu: FoodService.LEGACY_TAG_MENU, recordedAt } }); }
  async one(p: AuthPrincipal, id: string) { const entry = await this.foods.findOne({ where: { id, ...this.where(p) } }); if (!entry) throw new NotFoundException("식단 기록을 찾을 수 없습니다."); const inherited = await this.legacyTagsAt(p, entry.recordedAt); entry.tags = [...new Set([...(entry.tags ?? []), ...inherited.flatMap((item) => item.tags ?? [])])]; return entry; }
  async create(p: AuthPrincipal, dto: CreateFoodEntryDto) {
    const menus = this.menusFrom(dto.menu);
    const recordedAt = dto.recordedAt ? new Date(dto.recordedAt) : new Date();
    return this.foods.save(menus.map((menu) => this.foods.create({ ...this.owner(p), menu, tags: dto.tags ?? [], recordedAt })));
  }
  async update(p: AuthPrincipal, id: string, dto: UpdateFoodEntryDto) { const entry = await this.one(p, id); const originalRecordedAt = entry.recordedAt; if (dto.menu !== undefined) entry.menu = dto.menu.trim(); if (dto.tags !== undefined) entry.tags = dto.tags; if (dto.recordedAt !== undefined) entry.recordedAt = new Date(dto.recordedAt); const saved = await this.foods.save(entry); const legacyRows = await this.legacyTagsAt(p, originalRecordedAt); const staleRows = legacyRows.filter((item) => item.id !== saved.id); if (staleRows.length) await this.foods.remove(staleRows); return saved; }
  async remove(p: AuthPrincipal, id: string) { await this.foods.remove(await this.one(p, id)); }
  async suggestions(p: AuthPrincipal, query: string) { if (query.trim().length < 2) return []; const rows = await this.foods.find({ where: this.where(p), order: { recordedAt: "DESC" }, take: 100 }); return [...new Set(rows.map((row) => row.menu).filter((menu) => menu.startsWith(query.trim())))].slice(0, 6); }
}
