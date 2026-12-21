import {Module} from "@nestjs/common";
import {TypeOrmModule} from "@nestjs/typeorm";
import {AuthModule} from "../auth/auth.module";
import {SuggestionsModule} from "../suggestions/suggestions.module";
import {FoodController} from "./food.controller";
import {FoodEntryEntity} from "./food.entity";
import {FoodService} from "./food.service";
@Module({
  imports: [
    AuthModule,
    SuggestionsModule,
    TypeOrmModule.forFeature([FoodEntryEntity]),
  ],
  controllers: [FoodController],
  providers: [FoodService],
})
export class FoodModule {}
