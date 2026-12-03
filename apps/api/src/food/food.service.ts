import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";
import type { AuthPrincipal } from "../auth/auth.types";
import { CreateFoodEntryDto } from "./dto/create-food-entry.dto";
import { FoodEntryEntity } from "./food.entity";
@Injectable()
export class FoodService {
  constructor(@InjectRepository(FoodEntryEntity) private readonly foods: Repository<FoodEntryEntity>) {}
  private where(p: AuthPrincipal) { return p.kind === "mercury" ? { mercuryUserId: p.mercuryUserId } : { userId: p.legacyDeviceUserId, mercuryUserId: IsNull() }; }
  private owner(p: AuthPrincipal) { return p.kind === "mercury" ? { userId: null, mercuryUserId: p.mercuryUserId } : { userId: p.legacyDeviceUserId, mercuryUserId: null }; }
  async all(p: AuthPrincipal) { return this.foods.find({ where: this.where(p), order: { recordedAt: "DESC" } }); }
  async create(p: AuthPrincipal, dto: CreateFoodEntryDto) { return this.foods.save(this.foods.create({ ...this.owner(p), menu: dto.menu.trim(), tags: dto.tags ?? [], recordedAt: dto.recordedAt ? new Date(dto.recordedAt) : new Date() })); }
  async suggestions(p: AuthPrincipal, query: string) { if (query.trim().length < 2) return []; const rows = await this.foods.find({ where: this.where(p), order: { recordedAt: "DESC" }, take: 100 }); return [...new Set(rows.map((row) => row.menu).filter((menu) => menu.startsWith(query.trim())))].slice(0, 6); }
}
