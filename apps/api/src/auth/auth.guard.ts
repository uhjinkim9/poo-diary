import {elapsedMs, type AuthTiming} from "./auth-timing";
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type {FastifyRequest} from "fastify";
import {AuthService} from "./auth.service";

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const start = performance.now();
    const uptimeSec = Math.floor(process.uptime());
    const timing: AuthTiming = {didRefresh: false};
    let outcome = "error";
    try {
      const principal = await this.authService.resolvePrincipal(request, timing);
      if (!principal) {
        outcome = "unauthorized";
        throw new UnauthorizedException("로그인이 필요합니다.");
      }
      request.authPrincipal = principal;
      outcome = "ok";
      return true;
    } finally {
      console.log(JSON.stringify({
        event: "[auth-timing]",
        method: request.method,
        route: request.routeOptions?.url ?? "unknown",
        uptimeSec,
        outcome,
        ...timing,
        totalMs: elapsedMs(start),
      }));
    }
  }
}
