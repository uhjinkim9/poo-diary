import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import type {FastifyRequest} from "fastify";
import {DataSource} from "typeorm";
import {MercuryUserEntity} from "../auth/auth.entities";

@Injectable()
export class CycleEnabledGuard implements CanActivate {
  constructor(private readonly source: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const {authPrincipal} = context.switchToHttp().getRequest<FastifyRequest>();
    if (
      authPrincipal?.kind === "mercury" &&
      !(await this.source.manager.existsBy(MercuryUserEntity, {
        id: authPrincipal.mercuryUserId,
        cycleEnabled: true,
      }))
    ) {
      throw new ForbiddenException("프로필에서 월경 주기 관리가 꺼져 있어요.");
    }
    return true;
  }
}
