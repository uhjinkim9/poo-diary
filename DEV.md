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

## 오늘의 AI 팁

개발 환경에서는 `apps/api/.env`에만 다음 값을 설정합니다. 키가 비어 있으면 API는 정상 시작하고 팁 생성만 비활성화됩니다.

```dotenv
GEMINI_API_KEY=<활성 Cloud Billing 프로젝트의 Gemini API 키>
GEMINI_MODEL=gemini-3.5-flash-lite
```

`GEMINI_MODEL`은 선택 항목입니다. 팁은 한국시간 오전 8시에 최근 14일 기록이 있는 활성 계정에 발행됩니다. 앱은 계정 식별자나 메모 원문을 전송하지 않으며, 주기 설정이 켜진 경우에만 기록에서 추정한 주기 단계·예정일을 입력에 포함합니다. 건강 기록 요약이 외부 API로 전송되므로 운영에 활성화하기 전에 사용자에게 처리 방식을 고지하고, 민감 정보를 무료 할당량으로 처리하지 마세요. [Gemini API 데이터 처리 약관](https://ai.google.dev/gemini-api/terms)

운영에서는 API Deployment와 같은 네임스페이스에 `poo-diary-gemini` Secret을 만들고 `GEMINI_API_KEY` 키를 설정합니다. Helm 차트의 `charts/poo-diary/values.yaml`에서 기존 배열 항목과 함께 추가합니다.

```yaml
api:
  envFromSecrets:
    - secretName: poo-diary-db-secret
    - secretName: poo-diary-oidc
    - secretName: poo-diary-gemini
```

기본 모델을 바꾸려면 `api.env.GEMINI_MODEL`에 모델 이름을 지정합니다. 실제 API 키는 Git이나 웹 환경 변수에 넣지 않습니다. Secret 값을 교체한 뒤에는 API Pod를 재시작해 새 값을 읽도록 합니다. 스케줄러가 API 안에서 실행되므로 별도 CronJob은 필요하지 않습니다.
