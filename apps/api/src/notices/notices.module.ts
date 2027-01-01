import {Module} from "@nestjs/common";
import {TypeOrmModule} from "@nestjs/typeorm";
import {AdminGuard} from "../admin/admin.guard";
import {AuthModule} from "../auth/auth.module";
import {AdminNoticesController} from "./admin-notices.controller";
import {NoticesController} from "./notices.controller";
import {NoticesService} from "./notices.service";
import {PopupNoticeDismissalEntity} from "./popup-notice-dismissal.entity";
import {PopupNoticeEntity} from "./popup-notice.entity";

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      PopupNoticeEntity,
      PopupNoticeDismissalEntity,
    ]),
  ],
  controllers: [NoticesController, AdminNoticesController],
  providers: [NoticesService, AdminGuard],
})
export class NoticesModule {}
