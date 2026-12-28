import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import type {FastifyReply, FastifyRequest} from "fastify";
import {AuthGuard} from "../auth/auth.guard";
import {ExportService} from "./export.service";
import {ImportService} from "./import.service";

const seoulDate = new Intl.DateTimeFormat("en-CA", {timeZone: "Asia/Seoul"});

@Controller("export")
@UseGuards(AuthGuard)
export class ExportController {
  constructor(
    private readonly exports: ExportService,
    private readonly imports: ImportService,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async export(
    @Req() request: FastifyRequest,
    @Res({passthrough: true}) reply: FastifyReply,
  ) {
    const principal = request.authPrincipal;
    if (!principal?.mercuryUserId) throw new UnauthorizedException();
    const data = await this.exports.exportUser(principal.mercuryUserId);
    const filename = `poo-diary-export-${seoulDate.format(new Date(data.exportedAt))}.json`;
    reply.header("Content-Disposition", `attachment; filename="${filename}"`);
    return data;
  }

  @Post("import")
  @HttpCode(HttpStatus.OK)
  @Header("Cache-Control", "no-store")
  async import(@Req() request: FastifyRequest) {
    const principal = request.authPrincipal;
    if (!principal?.mercuryUserId) throw new UnauthorizedException();
    return this.imports.importUser(principal.mercuryUserId, request.body);
  }
}
