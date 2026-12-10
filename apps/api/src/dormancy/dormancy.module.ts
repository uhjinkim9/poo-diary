import { Module } from "@nestjs/common";
import { DormancyInternalController } from "./dormancy.controller";
import { DormancyService } from "./dormancy.service";

@Module({
  controllers: [DormancyInternalController],
  providers: [DormancyService],
})
export class DormancyModule {}
