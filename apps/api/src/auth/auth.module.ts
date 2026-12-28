import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import {
  AccountAccessLogEntity,
  AppSessionEntity,
  MercuryUserEntity,
  OidcAuthTransactionEntity,
} from "./auth.entities";
import { AuthController } from "./auth.controller";
import { AuthGuard } from "./auth.guard";
import { AuthService } from "./auth.service";
import { UsersController } from "./users.controller";
import { MercuryIdentityService } from "./mercury-identity.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MercuryUserEntity,
      AccountAccessLogEntity,
      OidcAuthTransactionEntity,
      AppSessionEntity,
    ]),
  ],
  controllers: [AuthController, UsersController],
  providers: [AuthService, AuthGuard, MercuryIdentityService],
  exports: [AuthService, AuthGuard],
})
export class AuthModule {}
