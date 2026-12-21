import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { InBodyController } from "./inbody.controller";
import { InBodyRecordEntity } from "./inbody.entity";

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([InBodyRecordEntity])],
  controllers: [InBodyController],
})
export class InBodyModule {}
