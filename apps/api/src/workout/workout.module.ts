import {Module} from "@nestjs/common";
import {TypeOrmModule} from "@nestjs/typeorm";
import {AuthModule} from "../auth/auth.module";
import {WorkoutController} from "./workout.controller";
import {
  CardioRecordEntity,
  ClimbingResultEntity,
  StrengthSetEntity,
  WorkoutSessionEntity,
} from "./workout.entities";
import {WorkoutService} from "./workout.service";
@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      WorkoutSessionEntity,
      StrengthSetEntity,
      ClimbingResultEntity,
      CardioRecordEntity,
    ]),
  ],
  controllers: [WorkoutController],
  providers: [WorkoutService],
})
export class WorkoutModule {}
