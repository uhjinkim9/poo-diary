import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { ValidationPipe } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import fastifyHelmet from "@fastify/helmet";
import fastifyRateLimit from "@fastify/rate-limit";
import { AppModule } from "./app.module";
import {
  bodyLimitForRoute,
  GLOBAL_RATE_LIMIT,
  isRateLimitExcludedPath,
  strictRateLimitForRoute,
} from "./common/security";

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    // Traefik 인그레스(1 hop) 뒤에서 실제 클라이언트 IP를 요청 한도 키로 쓴다.
    new FastifyAdapter({ trustProxy: 1 }),
  );

  const fastify = app.getHttpAdapter().getInstance();
  fastify.addHook("onRoute", (routeOptions) => {
    const limit = strictRateLimitForRoute(
      routeOptions.method,
      routeOptions.url,
    );
    if (limit) {
      routeOptions.config = { ...routeOptions.config, rateLimit: limit };
    }
    const bodyLimit = bodyLimitForRoute(routeOptions.method, routeOptions.url);
    if (bodyLimit) {
      routeOptions.bodyLimit = bodyLimit;
    }
  });

  await app.register(fastifyHelmet, {
    // Swagger UI(인라인 스크립트)와 프록시 환경을 막지 않도록 CSP는 끈다.
    contentSecurityPolicy: false,
  });
  await app.register(fastifyRateLimit, {
    global: true,
    max: GLOBAL_RATE_LIMIT.max,
    timeWindow: GLOBAL_RATE_LIMIT.timeWindow,
    allowList: (request) => isRateLimitExcludedPath(request.url),
    errorResponseBuilder: () => ({
      statusCode: 429,
      error: "Too Many Requests",
      message: "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.",
    }),
  });

  // CORS — WEB_URL 콤마 구분으로 여러 origin 허용, 미설정 시 전체 허용
  const rawOrigin = process.env.WEB_URL ?? "*";
  const allowedOrigins =
    rawOrigin === "*" ? true : rawOrigin.split(",").map((o) => o.trim());
  app.enableCors({
    origin: allowedOrigins,
    credentials: allowedOrigins !== true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    exposedHeaders: ["Content-Disposition"],
  });

  // 전역 Validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Swagger (개발 환경)
  if (process.env.NODE_ENV !== "production") {
    const config = new DocumentBuilder()
      .setTitle("Poo Diary API")
      .setDescription("💩 배변 일지 API 문서")
      .setVersion("1.0")
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup("api/docs", app, document);
  }

  const port = process.env.PORT ?? 3001;
  await app.listen(port, "0.0.0.0");
  console.log(`🚀 API server running on http://localhost:${port}`);
  console.log(`📖 Swagger docs: http://localhost:${port}/api/docs`);
}

bootstrap();
