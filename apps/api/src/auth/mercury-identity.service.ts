import {Injectable, Logger, ServiceUnavailableException} from "@nestjs/common";
import {ConfigService} from "@nestjs/config";

@Injectable()
export class MercuryIdentityService {
  private readonly logger = new Logger(MercuryIdentityService.name);
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.baseUrl = config
      .get<string>("MERCURY_IDENTITY_API_URL", "")
      .replace(/\/$/, "");
  }

  async sync(accessToken: string): Promise<void> {
    if (!this.baseUrl) {
      throw new ServiceUnavailableException(
        "Mercury Identity API 주소가 설정되지 않았습니다.",
      );
    }
    await this.call("/v1/users/me/sync", accessToken, {});
  }

  async reportPresence(
    accessToken: string,
    timeZone: string,
  ): Promise<number | undefined> {
    if (!this.baseUrl) return;
    const response = await fetch(`${this.baseUrl}/v1/me/presence`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5_000),
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({timeZone}),
    });
    await response.body?.cancel();
    return response.status;
  }

  private async call(
    path: string,
    accessToken: string,
    body: object,
  ): Promise<void> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
    } catch (error) {
      this.logger.error(
        `Mercury Identity request failed before receiving a response: ${path}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new ServiceUnavailableException(
        "Mercury Identity API에 연결할 수 없습니다.",
      );
    }
    if (!response.ok) {
      const responseText = await response.text().catch(() => "");
      this.logger.error(
        `Mercury Identity request rejected: ${path} (${response.status})${
          responseText ? ` - ${responseText.slice(0, 500)}` : ""
        }`,
      );
      throw new ServiceUnavailableException(
        `Mercury Identity API 동기화 실패 (${response.status})`,
      );
    }
  }
}
