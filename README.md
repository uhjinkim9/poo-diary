# 💩 Poo Diary

> 일상의 배변·식단·운동 기록을 통해 건강 패턴을 가볍고 꾸준하게 관리하는 PWA 서비스

**[Poo Diary 바로가기](https://poo-diary.mercury-lab.uk/)** · [소개 글 보기](https://blog.naver.com/rtqa/224510393688)

매일 먹는 음식과 운동, 그리고 그에 따른 몸의 반응은 서로 연결되어 있지만, 막상 이를 한곳에 모아 패턴을 찾아보기는 쉽지 않습니다. 단순한 메모가 아니라 배변·식단·운동·월경 주기를 함께 기록하고, 내 기록을 바탕으로 경향까지 확인할 수 있는 개인 건강 로그 **Poo Diary**입니다.

브리스톨 대변 형태 척도를 기준으로 기록하며, 씀씀이표와 같은 **Mercury Lab 통합 계정**을 지원해 별도 가입 없이 한 계정으로 여러 기기에서 기록을 이어갈 수 있습니다. 모바일에서 매일 부담 없이 쓰도록 설치 가능한 PWA로 만들었습니다.

## 화면으로 보는 사용법

### 1. 오늘의 식단 추천과 월간 캘린더 (홈)

![홈 — TODAY'S FOOD IDEA와 월간 캘린더](docs/images/home.png)

홈 화면 상단의 **TODAY'S FOOD IDEA** 카드는 내 기록을 바탕으로 오늘의 참고 메뉴를 띄워 줍니다. 배변 2~72시간 전 식단 태그와 배변 기록이 쌓이면, 편안한 날과 자주 함께했던 음식 조합을 보여 줍니다. 의학적 진단이 아니라 내 기록에서 나온 개인적 경향이라는 점을 카드에도 함께 적어 둡니다.

아래 **월간 캘린더**에서는 날짜별 기록을 점으로 한눈에 확인하고, 날짜를 눌러 그날의 기록을 보거나 새 기록을 추가할 수 있습니다.

### 2. 배변·식단·운동 통합 타임라인 (기록)

![기록 — 배변·식단·운동 통합 타임라인](docs/images/records.png)

날짜별로 세 가지 로그를 시간순으로 모아 봅니다.

- **배변 기록** — 브리스톨 유형(1~7유형), 색상, 통증·배변 경험, 컨디션과 메모를 빠르게 입력
- **식단 기록** — 메뉴와 식사 시각, 식단 태그(육류, 채소, 면류 등)를 기록. 쉼표로 입력한 여러 메뉴는 통계용으로 분리해 저장하면서도 수정할 때는 한 끼로 함께 관리
- **운동 기록** — 클라이밍 성공 횟수·암장 이름(선택), 러닝 거리·페이스·케이던스, 웨이트 세트·중량, 헬스장 유산소 기구(러닝머신·사이클·일립티컬·스텝밀)의 시간·레벨·속도·거리·계단 수 등

식단 메뉴와 웨이트 동작, 클라이밍 암장 이름은 이전에 입력한 값으로 자동완성됩니다. 오타 등으로 남은 후보는
목록 행 오른쪽의 `×` 로 지울 수 있고, 이때 저장된 식단·운동 기록은 그대로 남습니다.

하단 중앙의 `+` 버튼을 누르면 어느 화면에서든 빠르게 새 기록을 남길 수 있습니다.

### 3. 식단 영향과 운동 여부를 비교하는 통계 (분석)

![분석 — 기간별 통계와 식단·운동 상관관계](docs/images/analysis.png)

분석 탭에서는 일간·주간·월간·전체 단위로 배변·운동·식단 통계를 확인합니다. **일간** 배변 분석은 그날 배변 기록마다 **직전 배변 이후 ~ 배변 2시간 전(최대 72시간)**에 먹은 식단을 메뉴·태그·경과 시간과 함께 **이 배변 활동에 관여한 식단**으로 연결해 보여 주고(앞선 배변으로 이미 빠져나간 식사는 빼고, 3일 넘게 배변이 없었을 때만 72시간 전까지 봅니다), 주간·월간·전체의 **식단 영향 분석**은 배변 2~72시간 전 식단 태그를 연결해 평균 유형과 통증 비율을 보여 주고, 통증이나 묽은 변·단단한 변이 있었던 배변 비율과 같은 기간 섭취 횟수 대비 배변 연결 비율로 위험도를 계산해 2회 이상 기록된 태그부터 보여 줍니다. **운동 여부와 배변 상태** 섹션은 운동한 날과 하지 않은 날의 평균 컨디션을 나란히 비교합니다. 4대 운동의 최근 중량 추이도 함께 볼 수 있습니다.

**리포트** 탭은 같은 기간의 기록을 다이어트 관점에서 한 번에 정리합니다. 밤 10시~새벽 4시 식사(야식) 횟수와 비율, 최근 야식 메뉴, 식단 태그를 7개 묶음(단백질·채소·밥면빵·가공·단음식·알코올·카페인)으로 묶은 밸런스 비율, 운동 일수와 주간 근력 볼륨(무게×횟수) 추이를 보여 주고, 야식 빈도·채소 부족·가공식품·볼륨 변화처럼 먼저 챙길 점을 문장으로 짚어 줍니다. 추가 마이그레이션 없이 이미 저장된 식단·운동 기록으로만 계산합니다.

### 4. 주기와 장 컨디션 연결 (주기)

![주기 — 월경 주기 예측과 장 컨디션 연동](docs/images/cycle.png)

주기 탭에서는 최근 기록을 바탕으로 평균 주기와 다음 시작 예정일, 가임기·배란일 추정을 캘린더로 보여 줍니다. 현재 주기 단계에 맞춰 장 컨디션 변화와 참고 안내를 함께 제공하고, 배변 기록에는 월경 일차가 자동으로 반영됩니다.

## 관리자 콘솔 (`/admin`)

운영자는 [https://poo-diary.mercury-lab.uk/admin](https://poo-diary.mercury-lab.uk/admin)에서 Mercury 통합 계정과 푸 다이어리 사용 현황을 확인합니다.

- **로그인·권한**: 기존 Keycloak(`accounts.mercury-lab.uk/realms/mercury`) OIDC 로그인을 그대로 사용합니다. 로그인 전에는 `/admin`이 `/api/auth/oidc/login?returnTo=/admin`으로 이동하고, 로그인 후 `/admin`으로 돌아옵니다. Access Token의 Keycloak realm 역할 `mercury-admin`이 있는 계정만 대시보드를 볼 수 있고, 일반 계정은 403 안내 화면이 표시됩니다.
- **조회 화면**: 운영 현황(최근 5분 Mercury 실시간 활동·최근 30일 요약), 사용자 활성도, 가입한 통합 계정, 사용자 접속 기록, 30일 이상 미접속 계정(휴면 상태 포함).
- **실시간 활동**: 관리자 본인의 Access Token으로 Mercury Identity의 `/v1/admin/presence/summary`를 조회하므로 별도의 계정 연결이나 API 키가 필요 없습니다.
- **호환성**: 예전 Curation Space가 사용하던 `/monitoring/v1/*` 공유 키 API는 Curation Space가 내려가기 전까지 그대로 유지합니다.

## 모바일에서 앱처럼 쓰기 (PWA)

Poo Diary는 별도 앱스토어 설치 없이 브라우저에서 앱처럼 사용할 수 있습니다. 설치하면 홈 화면 아이콘으로 바로 실행되고, 전체 화면에 가까운 경험으로 쓸 수 있습니다.

| 기기                    | 설치 방법                                                                                                     |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| iPhone / iPad (Safari)  | 서비스 접속 → 하단 **공유** 버튼 → **홈 화면에 추가** → **추가**                                              |
| Android (Chrome)        | 서비스 접속 → 브라우저 메뉴 `⋮` → **앱 설치** 또는 **홈 화면에 추가**                                         |
| Android (삼성 인터넷)   | 서비스 접속 → 오른쪽 아래 **메뉴(≡)** → **현재 페이지 추가 → 홈 화면**, 또는 주소창 오른쪽 **설치(↓)** 아이콘 |
| Desktop (Chrome / Edge) | 주소창 오른쪽의 **설치** 아이콘을 누르거나, 브라우저 메뉴 → **저장 및 공유(또는 앱) → 앱으로 설치**           |

> 설치 메뉴가 보이지 않으면 HTTPS로 서비스에 접속했는지 확인하고, 페이지를 한 번 새로고침해 주세요.

## Discord로 알림 받기

**내 정보(👤) → 리마인더 → Discord로 받아보기**에서 Discord Incoming Webhook URL을 등록해 두면, 월경 주기 리마인더를 Discord 채널로 받습니다.

- **월경 예정 알림** — 예정 **7일 전 · 3일 전 · 예정 당일** 오전 8시(KST)
- **가임기 시작·배란일 추정** — 평균 주기를 기준으로 계산한 날짜에 알림
- **주기 기록 알림** — 월경 시작과 종료를 기록하면 그날 바로 안내

입력한 Webhook URL은 암호화해 보관하며, 저장 후에는 화면에 다시 노출하지 않습니다.

**연결 방법**

1. Discord 서버에서 알림을 받을 채널의 **채널 설정 → 연동 → 웹후크 만들기**로 이동해 웹훅 URL을 복사합니다.
2. Poo Diary 오른쪽 위 **내 정보(👤) → 리마인더(Discord로 받아보기)** 메뉴로 이동합니다.
3. **Discord Incoming Webhook URL** 입력란에 복사한 URL을 붙여 넣고 저장합니다.
4. **🧪 Discord 테스트 메시지 보내기** 버튼을 눌러 채널에 메시지가 정상 도착하는지 확인합니다.

## 기술 스택

| 영역     | 기술                                                        |
| -------- | ----------------------------------------------------------- |
| Frontend | Next.js 15, React 19, TanStack Query 5, Axios, Tailwind CSS |
| PWA      | next-pwa, Service Worker, Web App Manifest                  |
| Backend  | NestJS 10, Fastify, TypeORM, class-validator                |
| Database | PostgreSQL 16+                                              |
| Monorepo | pnpm workspaces, Turborepo, TypeScript                      |
| Delivery | Docker, GitHub Actions, GHCR, Helm, Argo CD, K3s            |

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

| 서비스  | 주소                           |
| ------- | ------------------------------ |
| Web     | http://localhost:3000          |
| API     | http://localhost:3001          |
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

| Method   | Endpoint                        | 설명                    |
| -------- | ------------------------------- | ----------------------- |
| `GET`    | `/health`                       | API 상태 확인           |
| `GET`    | `/diary`                        | 사용자의 전체 기록 조회 |
| `GET`    | `/diary/:id`                    | 기록 상세 조회          |
| `POST`   | `/diary`                        | 새 기록 생성            |
| `PATCH`  | `/diary/:id`                    | 기록 수정               |
| `DELETE` | `/diary/:id`                    | 기록 삭제               |
| `GET`    | `/diary/stats/food-correlation` | 식단별 상관관계 통계    |
| `GET`    | `/admin/me`                     | 관리자 세션·권한 확인   |
| `GET`    | `/admin/metrics/activity`       | 최근 N일 사용자 활성도  |
| `GET`    | `/admin/metrics/accounts`       | 가입한 통합 계정 목록   |
| `GET`    | `/admin/metrics/access`         | 사용자 접속 기록        |
| `GET`    | `/admin/metrics/inactive`       | N일 이상 미접속 계정    |
| `GET`    | `/admin/presence/summary`       | Mercury 실시간 활동     |

사용자별 데이터는 Mercury Lab OIDC 앱 세션을 기준으로 분리합니다.

## 브리스톨 대변 형태 척도

| 유형 | 의미                 |
| ---- | -------------------- |
| 1–2  | 변비 경향            |
| 3–4  | 정상 범위            |
| 5    | 식이섬유 부족 가능성 |
| 6–7  | 설사 경향            |

> 이 서비스의 분석 결과는 일상적인 건강 기록을 돕기 위한 정보이며 의료 진단을
> 대신하지 않습니다.
