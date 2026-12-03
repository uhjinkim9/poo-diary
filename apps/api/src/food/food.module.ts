import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { FoodController } from "./food.controller";
import { FoodEntryEntity } from "./food.entity";
import { FoodService } from "./food.service";
@Module({ imports: [TypeOrmModule.forFeature([FoodEntryEntity])], controllers: [FoodController], providers: [FoodService] }) export class FoodModule {}
