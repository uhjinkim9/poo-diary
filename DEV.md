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
GEMINI_FALLBACK_MODEL=
```

`GEMINI_MODEL`은 선택 항목입니다. 한국시간 오전 8시에 새 발행일로 넘어갑니다. 사용자가 **AI 팁 생성**을 누르면 최근 14일 기록과 최근 3일 메뉴 이름 최대 8개로 해당 발행일의 팁을 생성합니다. 앱은 계정 식별자나 메모 원문을 전송하지 않으며, 주기 설정이 켜진 경우에만 기록에서 추정한 주기 단계·예정일을 입력에 포함합니다. 건강 기록 요약이 외부 API로 전송되므로 운영에 활성화하기 전에 사용자에게 처리 방식을 고지하고, 민감 정보를 무료 할당량으로 처리하지 마세요. [Gemini API 데이터 처리 약관](https://ai.google.dev/gemini-api/terms)

### AI 질문권

질문권은 한국시간 자정에 갱신됩니다. 질문할 때마다 질문 원문, 목표, 최근 7일 집계와 최근 3일 인바디 수치를 Gemini에 보냅니다. 컨텍스트에는 계정 식별자, 이름, 이메일, 날짜 또는 대화 이력이 포함되지 않습니다. 사용자가 직접 질문에 적은 내용은 전송됩니다. 민감한 기록을 처리할 수 있는 Gemini 유료 서비스의 `GEMINI_API_KEY`를 사용합니다. [Gemini API 데이터 처리 약관](https://ai.google.dev/gemini-api/terms)

- `AI_QUESTION_DAILY_LIMIT` 기본 5회, 저장된 답변만 차감
- `AI_QUESTION_GLOBAL_DAILY_LIMIT` 기본 100회, 한국시간 기준 전체 질문 생성 시도 예산
- `AI_GEMINI_RPM_LIMIT` 기본 5회, 최근 60초 API 요청 예산
- `AI_GEMINI_RPD_LIMIT` 기본 150회, 미국 태평양시간 자정 기준 API 요청 예산
- `AI_QUESTION_RESET_ENABLED=true` 또는 `AI_QUESTION_RESET_USER_IDS`에 지정한 계정은 운영에서도 테스트 초기화 가능. 초기화로 사용자 질문 내역만 삭제되며 공유 예산은 복구되지 않습니다.

공유 API 예산은 같은 푸다이어리 DB를 사용하는 모든 API 복제본에서 오늘의 AI 팁과 질문권에 함께 적용되며 재시도·대체 모델 호출도 포함됩니다. 동일 Google 프로젝트의 다른 앱 트래픽을 고려해 [AI Studio의 실제 한도](https://aistudio.google.com/rate-limit?timeRange=last-28-days)에 맞춰 값을 낮추세요.

운영에서는 API Deployment와 같은 네임스페이스에 `poo-diary-gemini` Secret을 만들고 `GEMINI_API_KEY` 키를 설정합니다. Helm 차트의 `charts/poo-diary/values.yaml`에서 기존 배열 항목과 함께 추가합니다.

```yaml
api:
  envFromSecrets:
    - secretName: poo-diary-db-secret
    - secretName: poo-diary-oidc
    - secretName: poo-diary-gemini
```

기본 모델과 선택 대체 모델은 `api.env.GEMINI_MODEL`과 `api.env.GEMINI_FALLBACK_MODEL`로 설정합니다. 기본 모델이 429 또는 503을 반환하면 한 번 재시도하고, 최종 상태가 429·503·404일 때 대체 모델이 설정되어 있으면 한 번 호출합니다. 실제 API 키는 Git이나 웹 환경 변수에 넣지 않습니다. Secret 값을 교체한 뒤에는 API Pod를 재시작해 새 값을 읽도록 합니다.
