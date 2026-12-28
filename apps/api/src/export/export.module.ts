import {Module} from "@nestjs/common";
import {AuthModule} from "../auth/auth.module";
import {ExportController} from "./export.controller";
import {ExportService} from "./export.service";
import {ImportService} from "./import.service";

@Module({
  imports: [AuthModule],
  controllers: [ExportController],
  providers: [ExportService, ImportService],
})
export class ExportModule {}
