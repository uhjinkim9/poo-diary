# 개발 환경 실행 가이드

## 사전 요구사항

- Node.js 20+
- pnpm 9+
- Docker Desktop

## 1. 의존성 설치

```bash
pnpm install
```

API나 웹만 따로 빌드하거나 타입을 검사할 때는 먼저 `pnpm --filter @poo-diary/shared build`로 공통 패키지의 JavaScript와 타입 선언을 생성합니다. 루트의 `pnpm dev`와 `pnpm build`는 공통 패키지를 먼저 빌드합니다.

## 2. 환경 변수 설정

```bash
cp apps/api/.env.example apps/api/.env
```

`apps/api/.env`를 열어 DB 정보 확인 (기본값으로도 동작):

```env
PORT=3002
WEB_URL=http://localhost:3000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=5433
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=poo_diary
DB_SSL=false
```

## 3. 데이터베이스 실행

Docker Desktop이 실행 중인 상태에서:

```bash
docker compose up -d postgres
```

## 4. 개발 서버 실행

```bash
pnpm dev
```

| 서비스             | URL                            |
| ------------------ | ------------------------------ |
| 웹 (Next.js)       | http://localhost:3000          |
| API (NestJS)       | http://localhost:3002          |
| API 문서 (Swagger) | http://localhost:3002/api/docs |
| PostgreSQL         | 127.0.0.1:5433                 |

## 종료

```bash
docker compose down
```
