import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { AuthModule } from "../auth/auth.module";
import { MercuryUserEntity } from "../auth/auth.entities";
import { FeedbackController } from "./feedback.controller";
import { FeedbackService } from "./feedback.service";

@Module({ imports: [AuthModule, TypeOrmModule.forFeature([MercuryUserEntity])], controllers: [FeedbackController], providers: [FeedbackService] })
export class FeedbackModule {}
