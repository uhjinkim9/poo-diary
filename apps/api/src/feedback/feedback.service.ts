import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";
import {InjectRepository} from "@nestjs/typeorm";
import {Repository} from "typeorm";
import type {AuthPrincipal} from "../auth/auth.types";
import {MercuryUserEntity} from "../auth/auth.entities";

@Injectable()
export class FeedbackService {
  constructor(
    private readonly config: ConfigService,
    @InjectRepository(MercuryUserEntity)
    private readonly mercuryUsers: Repository<MercuryUserEntity>,
  ) {}

  private get webhookUrl() {
    return this.config.get<string>("DEVELOPER_DISCORD_WEBHOOK_URL", "").trim();
  }

  private assertWebhook(url: string) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new ServiceUnavailableException(
        "개발자 문의 채널이 아직 설정되지 않았어요.",
      );
    }
    if (
      !/^(discord\.com|(?:canary|ptb)\.discord\.com|discordapp\.com)$/.test(
        parsed.hostname,
      ) ||
      !parsed.pathname.startsWith("/api/webhooks/")
    ) {
      throw new ServiceUnavailableException(
        "개발자 문의 채널 설정이 올바르지 않아요.",
      );
    }
  }

  async submit(principal: AuthPrincipal, message: string) {
    const content = message.trim();
    if (!content) throw new BadRequestException("문의 내용을 입력해 주세요.");
    const webhook = this.webhookUrl;
    if (!webhook)
      throw new ServiceUnavailableException(
        "개발자 문의 채널이 아직 설정되지 않았어요.",
      );
    this.assertWebhook(webhook);
    const requester =
      principal.kind === "mercury"
        ? principal.mercuryUserId
        : principal.legacyDeviceUserId;
    const user =
      principal.kind === "mercury"
        ? await this.mercuryUsers.findOne({
            where: {id: principal.mercuryUserId},
          })
        : null;
    const email = user?.email ?? "이메일 정보 없음";
    const response = await fetch(webhook, {
      method: "POST",
      headers: {"content-type": "application/json"},
      body: JSON.stringify({
        content: `🛠️ **개발자 요청**\n앱: **Poo Diary**\n작성자 이메일: ${email}\n요청자 ID: \`${requester}\`\n\n${content}`,
        allowed_mentions: {parse: []},
      }),
    });
    if (!response.ok)
      throw new ServiceUnavailableException(
        "문의 전송에 실패했어요. 잠시 후 다시 시도해 주세요.",
      );
    return {sent: true};
  }
}
