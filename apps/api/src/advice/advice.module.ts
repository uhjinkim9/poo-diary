import {Module} from "@nestjs/common";
import {TypeOrmModule} from "@nestjs/typeorm";
import {AuthModule} from "../auth/auth.module";
import {AdviceController} from "./advice.controller";
import {AiAdviceService} from "./ai-advice.service";
import {DailyAdviceEntity} from "./daily-advice.entity";
import {AdviceQuestionEntity} from "./advice-question.entity";
import {AdviceQuestionService} from "./advice-question.service";
import {AdviceQuota} from "./advice-quota";

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([DailyAdviceEntity, AdviceQuestionEntity])],
  controllers: [AdviceController],
  providers: [AiAdviceService, AdviceQuestionService, AdviceQuota],
})
export class AdviceModule {}
