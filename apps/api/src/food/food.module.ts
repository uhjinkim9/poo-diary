import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { FoodController } from "./food.controller";
import { FoodEntryEntity } from "./food.entity";
import { FoodService } from "./food.service";
@Module({ imports: [AuthModule, TypeOrmModule.forFeature([FoodEntryEntity])], controllers: [FoodController], providers: [FoodService] }) export class FoodModule {}
