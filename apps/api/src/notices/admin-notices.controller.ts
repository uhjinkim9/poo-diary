import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import {ApiTags} from "@nestjs/swagger";
import {AdminGuard} from "../admin/admin.guard";
import {CreateNoticeDto} from "./dto/create-notice.dto";
import {UpdateNoticeDto} from "./dto/update-notice.dto";
import {NoticesService} from "./notices.service";

/**
 * 어드민 팝업 공지 관리 API.
 * 기존 `/admin` 권한 가드(mercury-admin 역할)를 그대로 쓴다.
 * 브라우저에서는 Next.js rewrites를 거쳐 `/api/admin/notices`로 호출한다.
 */
@ApiTags("admin")
@Controller("admin/notices")
@UseGuards(AdminGuard)
export class AdminNoticesController {
  constructor(private readonly notices: NoticesService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async list() {
    return {notices: await this.notices.listAll()};
  }

  @Post()
  @Header("Cache-Control", "no-store")
  create(@Body() dto: CreateNoticeDto) {
    return this.notices.create(dto);
  }

  @Patch(":id")
  @Header("Cache-Control", "no-store")
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateNoticeDto,
  ) {
    return this.notices.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header("Cache-Control", "no-store")
  async remove(@Param("id", ParseUUIDPipe) id: string) {
    await this.notices.remove(id);
  }
}
