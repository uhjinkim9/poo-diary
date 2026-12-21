import {Module} from "@nestjs/common";
import {TypeOrmModule} from "@nestjs/typeorm";
import {AuthModule} from "../auth/auth.module";
import {AdviceController} from "./advice.controller";
import {AiAdviceService} from "./ai-advice.service";
import {DailyAdviceEntity} from "./daily-advice.entity";

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([DailyAdviceEntity])],
  controllers: [AdviceController],
  providers: [AiAdviceService],
})
export class AdviceModule {}
