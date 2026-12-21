import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { DiaryModule } from "./diary/diary.module";
import { DiaryEntryEntity } from "./diary/diary.entity";
import { DailyBowelStatusEntity } from "./diary/daily-bowel-status.entity";
import { MenstrualCycleEntity } from "./cycle/menstrual-cycle.entity";
import { CycleModule } from "./cycle/cycle.module";
import { ReminderModule } from "./reminders/reminder.module";
import { WorkoutModule } from "./workout/workout.module";
import { FoodModule } from "./food/food.module";
import { InBodyModule } from "./inbody/inbody.module";
import { InBodyRecordEntity } from "./inbody/inbody.entity";
import { FeedbackModule } from "./feedback/feedback.module";
import { MonitoringModule } from "./monitoring/monitoring.module";
import { MetricsModule } from "./metrics/metrics.module";
import { DormancyModule } from "./dormancy/dormancy.module";
import { SuggestionsModule } from "./suggestions/suggestions.module";
import { SuggestionHideEntity } from "./suggestions/suggestion-hide.entity";
import { FoodEntryEntity } from "./food/food.entity";
import {
  CardioRecordEntity,
  ClimbingResultEntity,
  StrengthSetEntity,
  WorkoutSessionEntity,
} from "./workout/workout.entities";
import {
  DiscordReminderDeliveryEntity,
  DiscordReminderSettingEntity,
} from "./reminders/reminder.entities";
import { AuthModule } from "./auth/auth.module";
import {
  AccountAccessLogEntity,
  AccountLinkEntity,
  AccountAuditLogEntity,
  AppSessionEntity,
  LegacyDeviceUserEntity,
  MercuryUserEntity,
  OidcAuthTransactionEntity,
} from "./auth/auth.entities";
import { AddMercuryIdentity1725321600000 } from "./migrations/1725321600000-add-mercury-identity";
import { AddAccountAuditLogs1788624000000 } from "./migrations/1788624000000-add-account-audit-logs";
import { AddBowelExperienceAndDailyStatus1790208000000 } from "./migrations/1790208000000-add-bowel-experience-and-daily-status";
import { AddMenstrualCycles1790294400000 } from "./migrations/1790294400000-add-menstrual-cycles";
import { AddPushNotifications1790380800000 } from "./migrations/1790380800000-add-push-notifications";
import { ReplacePushWithDiscordReminders1790467200000 } from "./migrations/1790467200000-replace-push-with-discord-reminders";
import { AddWorkoutRecords1790553600000 } from "./migrations/1790553600000-add-workout-records";
import { RemoveStrengthSetPerson1790557200000 } from "./migrations/1790557200000-remove-strength-set-person";
import { AddRunningRecord1790640000000 } from "./migrations/1790640000000-add-running-record";
import { AddFoodEntries1790726400000 } from "./migrations/1790726400000-add-food-entries";
import { AddFoodEntryTags1790812800000 } from "./migrations/1790812800000-add-food-entry-tags";
import { SplitFoodEntryMenus1790899200000 } from "./migrations/1790899200000-split-food-entry-menus";
import { AddFoodMealGroups1790985600000 } from "./migrations/1790985600000-add-food-meal-groups";
import { RemoveBowelCheerReminders1791072000000 } from "./migrations/1791072000000-remove-bowel-cheer-reminders";
import { AddMonitoringActivityIndexes1791158400000 } from "./migrations/1791158400000-add-monitoring-activity-indexes";
import { AddAccountAccessLogs1791244800000 } from "./migrations/1791244800000-add-account-access-logs";
import { AddAccessLogPaginationIndex1791331200000 } from "./migrations/1791331200000-add-access-log-pagination-index";
import { AddPooDiaryDormancy1791417600000 } from "./migrations/1791417600000-add-poo-diary-dormancy";
import { AddSuggestionHides1791504000000 } from "./migrations/1791504000000-add-suggestion-hides";
import { AddCardioRecords1791590400000 } from "./migrations/1791590400000-add-cardio-records";
import { AddInBodyRecords1791676800000 } from "./migrations/1791676800000-add-inbody-records";
import { AddUserGoalMode1791763200000 } from "./migrations/1791763200000-add-user-goal-mode";
import { AddClimbingGymName1791676800000 } from "./migrations/1791676800000-add-climbing-gym-name";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: "postgres",
        host: config.get<string>("DB_HOST", "localhost"),
        port: config.get<number>("DB_PORT", 5432),
        username: config.get<string>("DB_USER", "postgres"),
        password: config.get<string>("DB_PASSWORD", "postgres"),
        database: config.get<string>("DB_NAME", "poo_diary"),
        entities: [
          DiaryEntryEntity,
          DailyBowelStatusEntity,
          MenstrualCycleEntity,
          DiscordReminderSettingEntity,
          DiscordReminderDeliveryEntity,
          WorkoutSessionEntity,
          StrengthSetEntity,
          ClimbingResultEntity,
          CardioRecordEntity,
          FoodEntryEntity,
          InBodyRecordEntity,
          SuggestionHideEntity,
          LegacyDeviceUserEntity,
          MercuryUserEntity,
          AccountLinkEntity,
          AccountAuditLogEntity,
          AccountAccessLogEntity,
          OidcAuthTransactionEntity,
          AppSessionEntity,
        ],
        migrations: [
          AddMercuryIdentity1725321600000,
          AddAccountAuditLogs1788624000000,
          AddBowelExperienceAndDailyStatus1790208000000,
          AddMenstrualCycles1790294400000,
          AddPushNotifications1790380800000,
          ReplacePushWithDiscordReminders1790467200000,
          AddWorkoutRecords1790553600000,
          RemoveStrengthSetPerson1790557200000,
          AddRunningRecord1790640000000,
          AddFoodEntries1790726400000,
          AddFoodEntryTags1790812800000,
          SplitFoodEntryMenus1790899200000,
          AddFoodMealGroups1790985600000,
          RemoveBowelCheerReminders1791072000000,
          AddMonitoringActivityIndexes1791158400000,
          AddAccountAccessLogs1791244800000,
          AddAccessLogPaginationIndex1791331200000,
          AddPooDiaryDormancy1791417600000,
          AddSuggestionHides1791504000000,
          AddCardioRecords1791590400000,
          AddInBodyRecords1791676800000,
          AddUserGoalMode1791763200000,
          AddClimbingGymName1791676800000,
        ],
        migrationsRun: true,
        // config.get<string>("DB_MIGRATIONS_RUN", "false") === "true",
        // synchronize: config.get<string>("NODE_ENV") !== "production",
        synchronize: false,
        logging: config.get<string>("NODE_ENV") === "development",
        ssl:
          config.get<string>("DB_SSL") === "true"
            ? { rejectUnauthorized: false }
            : false,
      }),
    }),
    AuthModule,
    DiaryModule,
    CycleModule,
    ReminderModule,
    WorkoutModule,
    FoodModule,
    InBodyModule,
    FeedbackModule,
    MonitoringModule,
    MetricsModule,
    DormancyModule,
    SuggestionsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
