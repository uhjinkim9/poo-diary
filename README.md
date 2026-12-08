# 💩 Poo Diary

> 일상의 배변 기록을 통해 건강 패턴을 가볍고 꾸준하게 관리하는 PWA 서비스

[서비스 바로가기](https://poo-diary.mercury-lab.uk)

Poo Diary는 브리스톨 대변 형태 척도를 기반으로 배변·식단·운동·생리 주기를 한곳에
기록하고, 내 생활 습관과 컨디션의 관계를 가볍게 살펴보는 풀스택 웹 애플리케이션입니다.
모바일에서 매일 부담 없이 사용할 수 있도록 설치 가능한 PWA로 구현했습니다.

## Mercury Lab Curation Space 운영 지표 API

`GET /monitoring/v1/usage?days=30`은 Curation Space 전용의 비식별 집계 API입니다. 이메일·사용자 ID·개별 기록은 반환하지 않으며, KST 기준 통합계정 수와 일자별 신규/활성 사용자 수만 반환합니다. 활성 사용자는 해당 날짜에 배변·식단·운동·주기 기록을 생성하거나 수정한 통합계정입니다.

요청에는 배포 시크릿의 `MERCURY_CURATION_MONITORING_API_KEY`와 동일한 값을 다음 헤더로 전달해야 합니다. API와 Curation Space 양쪽 Secret으로만 주입하세요. 키가 비어 있으면 API는 의도적으로 `503`을 반환합니다.

```http
X-Mercury-Curation-Key: <shared-secret>
```

KST 기준 특정 날짜의 활성 Mercury 통합계정 ID는 `GET /monitoring/v1/accounts?date=2026-12-08`로 조회합니다. 날짜 기준과 요청 헤더는 집계 API와 동일합니다.

응답은 중복을 제거한 `ids`를 최대 50개까지 반환합니다. `nextCursor`가 있으면 같은 `date`와 함께 `after`에 전달해 다음 페이지를 조회합니다. `date`를 생략하면 전체 계정 목록을 조회합니다.

`GET /monitoring/v1/access-logs`는 같은 `X-Mercury-Curation-Key` 헤더로 로그인·접속 이력을 조회합니다. 응답의 `logs`에는 최신순으로 최대 50건이 담기며, 각 항목은 `id`, `mercuryUserId`, `eventType` (`login` 또는 `access`), `createdAt` (UTC)을 포함합니다. `nextCursor`가 있으면 다음 요청의 `after`에 전달합니다.

`login`은 로그인 성공마다 기록합니다. `access`는 같은 통합계정의 마지막 접속 로그가 기록된 뒤 5분이 지나면, 다음 인증 요청에서 다시 기록합니다.

## 앱으로 설치하기 (PWA)

Poo Diary는 별도 앱스토어 설치 없이 브라우저에서 앱처럼 사용할 수 있습니다. 설치 후에는
홈 화면 아이콘으로 바로 열 수 있고, 전체 화면에 가까운 경험으로 사용할 수 있습니다.

| 기기 | 설치 방법 |
| --- | --- |
| iPhone / iPad (Safari) | 서비스 접속 → 하단 **공유** 버튼 → **홈 화면에 추가** → **추가** |
| Android (Chrome) | 서비스 접속 → 브라우저 메뉴 `⋮` → **앱 설치** 또는 **홈 화면에 추가** |
| Desktop (Chrome / Edge) | 주소창 오른쪽의 설치 아이콘을 누르거나 브라우저 메뉴에서 **앱 설치** 선택 |

> 설치 메뉴가 보이지 않으면 HTTPS로 서비스에 접속했는지 확인하고, 페이지를 한 번 새로고침해 주세요.

## 주요 기능

- **간편한 배변 기록** — 브리스톨 유형, 색상, 통증·배변 경험, 컨디션과 메모를 빠르게 입력
- **식단 기록과 개인화 분석** — 메뉴·식사 시각·식단 태그를 기록하고, 배변 전 식단과의 시간 기반 경향을 통계로 확인
- **식사 묶음 관리** — 쉼표로 입력한 여러 메뉴는 통계용으로 분리 저장하면서도 수정할 때는 한 끼로 함께 관리
- **운동 기록** — 헬스 세트·중량, 클라이밍 성공 횟수, 러닝 거리·페이스·케이던스 등 주요 운동 기록 지원
- **생리 주기** — 생리 기록, 예상 시작일·가임기·배란일을 캘린더에서 확인하고 배변 기록의 생리 일차를 자동 반영
- **개인화 통계** — 배변·운동·식단을 기간별로 분리 분석하고, 4대 운동의 최근 중량 추이도 제공
- **통합 계정과 알림** — Mercury Lab OIDC 로그인으로 여러 기기에서 이용하고 Discord 리마인더를 설정
- **모바일 사용성** — 반응형 UI, 홈 화면 설치와 정적 자산 캐시를 지원하는 PWA
- **타입 안정성** — Web과 API가 DTO 및 도메인 타입을 workspace 패키지로 공유

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| Frontend | Next.js 15, React 19, TanStack Query 5, Axios, Tailwind CSS |
| PWA | next-pwa, Service Worker, Web App Manifest |
| Backend | NestJS 10, Fastify, TypeORM, class-validator |
| Database | PostgreSQL 16+ |
| Monorepo | pnpm workspaces, Turborepo, TypeScript |
| Delivery | Docker, GitHub Actions, GHCR, Helm, Argo CD, K3s |

## 아키텍처

```mermaid
flowchart LR
    U["Web / PWA 사용자"] --> W["Next.js Web"]
    W -->|"/api proxy"| A["NestJS API"]
    A --> D[("PostgreSQL")]

    G["GitHub Actions"] --> R["GHCR"]
    G --> H["Helm values 갱신"]
    H --> C["Argo CD"]
    C --> K["K3s"]
    R --> K
```

프론트엔드와 백엔드는 독립된 컨테이너로 실행하지만 하나의 Helm 차트와 Argo CD
Application으로 배포합니다. 브라우저의 `/api` 요청은 Web 서버를 통해 클러스터
내부 API Service로 전달되므로 외부에는 하나의 진입점만 노출됩니다.

## 프로젝트 구조

```text
poo-diary/
├── apps/
│   ├── web/                 # Next.js App Router 기반 PWA
│   └── api/                 # NestJS + Fastify REST API
├── packages/
│   └── shared/              # DTO, 도메인 타입 및 공통 상수
├── .github/workflows/       # 이미지 빌드 및 GitOps 자동화
├── docker-compose.yml       # 로컬 PostgreSQL
├── pnpm-workspace.yaml
└── turbo.json
```

## 설계 포인트

### 공유 타입 기반 모노레포

`@poo-diary/shared` 패키지에서 `DiaryEntry`, 식단·운동·주기 도메인 타입, 생성·수정
DTO, 브리스톨 유형과 식단 상수를 관리합니다. Web과 API가 동일한 계약을 사용하여
중복 선언과 타입 불일치를 줄였습니다.

### 서버 상태와 사용자 경험

TanStack Query로 조회 캐시와 mutation 이후 무효화를 관리합니다. PWA 캐시는
정적 자산과 네트워크 요청의 성격에 따라 분리해 모바일 환경의 재방문 속도와
연결 안정성을 높였습니다.

### GitOps 배포

`main` 브랜치가 갱신되면 GitHub Actions가 API와 Web 이미지를 동일 커밋 태그로
빌드해 GHCR에 게시합니다. 이어서 별도 Helm 저장소의 두 이미지 태그를 함께
갱신하고, Argo CD가 변경을 감지해 K3s에 자동 동기화합니다.

```text
Source push
  → API / Web image build
  → GHCR push (main-<sha7>)
  → Helm values update
  → Argo CD sync
  → K3s rollout
```

## 로컬 실행

### 요구 사항

- Node.js 20 이상
- pnpm 9
- Docker 또는 로컬 PostgreSQL 16

### 1. 저장소 준비

```bash
git clone https://github.com/uhjinkim9/poo-diary.git
cd poo-diary
pnpm install
```

### 2. PostgreSQL 실행

```bash
docker compose up -d
```

### 3. 환경 변수 설정

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
```

기본 개발 환경의 API 설정은 다음과 같습니다.

```env
PORT=3001
WEB_URL=http://localhost:3000
NODE_ENV=development
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=poo_diary
DB_SSL=false
```

### 4. 개발 서버 실행

```bash
pnpm dev
```

| 서비스 | 주소 |
| --- | --- |
| Web | http://localhost:3000 |
| API | http://localhost:3001 |
| Swagger | http://localhost:3001/api/docs |

개별 애플리케이션만 실행할 수도 있습니다.

```bash
pnpm --filter @poo-diary/web dev
pnpm --filter @poo-diary/api dev
```

## 품질 확인

```bash
pnpm type-check
pnpm lint
pnpm build
```

## 주요 API

| Method | Endpoint | 설명 |
| --- | --- | --- |
| `GET` | `/health` | API 상태 확인 |
| `GET` | `/diary` | 사용자의 전체 기록 조회 |
| `GET` | `/diary/:id` | 기록 상세 조회 |
| `POST` | `/diary` | 새 기록 생성 |
| `PATCH` | `/diary/:id` | 기록 수정 |
| `DELETE` | `/diary/:id` | 기록 삭제 |
| `GET` | `/diary/stats/food-correlation` | 식단별 상관관계 통계 |

사용자별 데이터는 Mercury Lab OIDC 앱 세션을 기준으로 분리합니다.

## 브리스톨 대변 형태 척도

| 유형 | 의미 |
| --- | --- |
| 1–2 | 변비 경향 |
| 3–4 | 정상 범위 |
| 5 | 식이섬유 부족 가능성 |
| 6–7 | 설사 경향 |

> 이 서비스의 분석 결과는 일상적인 건강 기록을 돕기 위한 정보이며 의료 진단을
> 대신하지 않습니다.
