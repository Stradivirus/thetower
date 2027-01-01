# The Tower 프로젝트 종합 코드 리뷰

- **리뷰 일시:** 2027-01-01
- **리뷰 범위:**
  - 프론트엔드: `/home/work/thetower/front` (React 19 + TypeScript + Vite + Tailwind + Recharts)
  - 백엔드: `/home/work/thetower/back` (FastAPI + SQLAlchemy Async + MySQL HeatWave)
  - 인프라/Docker: `/home/work/thetower/docker`, `/home/work/thetower/.dockerignore`

> 심각도 기준:
> - 🔴 **Critical**: 보안 취약점, 데이터 오염, 런타임 크래시 등 즉시 조치 권장
> - 🟠 **High**: 데이터 정확도 버그, 심각한 성능 저하, 동시성/장애 유발 가능
> - 🟡 **Medium**: 유지보수성·UX·엣지케이스 버그 및 잠재적 장애 요소
> - 🟢 **Low**: 죽은 코드, 정리 대상, 사소한 개선 사항

---

## 요약 대시보드

| 영역 | 🔴 Critical | 🟠 High | 🟡 Medium | 🟢 Low | 핵심 이슈 요약 |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **프론트엔드 (`front/`)** | 3 | 6 | 5 | 3 | 로그아웃 시 타 계정 캐시/자동동기화 누수, Hook 규칙 위반 크래시, 64비트 정밀도 손실, 메인스레드 블로킹 |
| **백엔드 (`back/`)** | 5 | 6 | 8 | 3 | Rate Limiter 미작동, `SECRET_KEY` 폴백, 전역 `TierRecord` 조작, 미인증 Slack API, 동기 I/O 블로킹, 통계/파싱 버그 |
| **Docker / Caddy (`docker/`)** | 1 | 4 | 1 | - | `.dockerignore` 패턴 버그(`front/node_modules` 전송), Caddy 압축 누락, 비해시 정적파일 `immutable` 캐시, 비루트/헬스체크 부재 |

---

# 1. 프론트엔드 (`front/`)

## 🔴 Critical

### F-01. 로그아웃/계정 전환 시 타 계정 데이터 유출 및 DB 덮어쓰기 위험
- **위치:**
  - `front/src/App.tsx:220-225`
  - `front/src/utils/datSessionCache.ts:14-36`
  - `front/src/utils/gdriveSyncConfig.ts:7-12, 96-107`
  - `front/src/hooks/useAutoDatSync.ts:87-205`
  - `front/src/hooks/useStonesData.ts:52`
- **원인:** `handleLogout()`이 `localStorage`의 `access_token`과 `sessionStorage`의 `guest_mode`만 삭제하고, 아래 상태를 비우지 않습니다.
  1. 메모리 캐시 `cachedDatSave` (복호화된 `playerInfo.dat` — 보석, 모듈, 난수 시드 포함)
  2. `localStorage`의 `thetower_gdrive_*` (구글 드라이브 Apps Script URL, SECRET_KEY, 자동 동기화 설정)
  3. `localStorage`의 `thetower_progress` (미사용 덤프)
- **영향:** 공용 브라우저에서 사용자 A 로그아웃 → 사용자 B 로그인 시:
  - B가 모듈뽑 예측 탭에서 A의 세이브 데이터를 그대로 볼 수 있습니다.
  - 자동 동기화가 켜져 있으면 `useAutoDatSync`가 A의 구글 드라이브 `.dat`를 받아 **B의 DB 계정에 전투 기록·티어·모듈·스톤 데이터를 그대로 덮어씁니다.**
- **개선 방안:** 로그아웃 시 `clearCachedDatSave()` 호출, `thetower_progress` 제거, `thetower_gdrive_*` 키를 사용자 ID별로 분리하거나 로그아웃 시 초기화.

### F-02. `UwSummaryModal` React Rules of Hooks 위반 (리사이즈 시 앱 크래시)
- **위치:** `front/src/components/Modal/SummaryModal.tsx:25-37`
- **원인:** `if (isMobileViewport()) return <SummaryModalMobile ... />` 조기 반환 **이후**인 37번째 줄에서 `useEscKey(onClose, isOpen)`를 호출합니다.
- **영향:** `UwSummaryModal`은 `MainPage`, `ModulesInfoPage`, `StonesPage`에 항상 마운트되어 있어, 768px 경계를 넘겨 리사이즈 후 리렌더되면 훅 호출 개수가 바뀌어 React 런타임 크래시(`Rendered more/fewer hooks than expected`)가 발생합니다.
- **개선 방안:** `useEscKey(onClose, isOpen && !isMobile)`를 조건부 `return` 위로 이동.

### F-03. `localStorage` 평문 시크릿 저장 및 GET 쿼리스트링 `SECRET_KEY` 노출 / URL 미검증
- **위치:**
  - `front/src/App.tsx:195, 233`, `front/src/utils/apiConfig.ts:16`
  - `front/src/utils/gdriveSyncConfig.ts:84-85, 126-130`
  - `front/src/components/Modal/DatSync/useDatSyncModal.ts:149-151`
  - `front/src/hooks/useAutoDatSync.ts:103, 127`
- **원인:**
  1. JWT `access_token`과 Google Apps Script `SECRET_KEY`가 평문 `localStorage`에 저장됩니다.
  2. `buildGdriveFetchUrl()`이 `?key=...` GET 쿼리스트링으로 시크릿을 전송해 브라우저 히스토리·프록시·서버 로그에 노출됩니다.
  3. `useDatSyncModal.ts:149`는 `http://` 및 임의 도메인을 허용하고, `useAutoDatSync.ts`는 URL 검증 없이 `fetch()`합니다.
- **개선 방안:** `buildGdriveFetchUrl()`에서 `/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/` 엄격한 화이트리스트 강제, `http://` 차단, 장기적으로 JWT는 `HttpOnly; Secure; SameSite=Lax` 쿠키 검토.

---

## 🟠 High

### F-04. 64비트 정수 정밀도 손실 (`.dat` 타임스탬프 & 초대형 코인 `Number` 오버플로우)
- **위치:**
  - `front/src/utils/dat/nrbfParser.ts:23-24`
  - `front/src/utils/dat/formatters.ts:32-36, 57-67`
  - `front/src/utils/dat/battleMapper.ts:82-86, 294-317`
- **원인:**
  1. `BinaryReader.i64()`/`u64()`가 `BigInt`를 즉시 `Number()`로 캐스팅하여 `.NET DateTime.ToBinary()`(약 `4.61e18`~`9.22e18` > `Number.MAX_SAFE_INTEGER` `9.007e15`)의 하위 ~10비트가 이미 깨진 뒤 `dotnetTicksToKstMinuteIso()`에서 다시 `BigInt(...)`로 감쌉니다.
  2. `toSafeInt()`가 `Math.round(Number(value || 0))`를 사용해 `Q(1e18)`, `s(1e21)`, `S(1e24)` 단위 코인에서 정밀도 손실 및 `JSON.stringify` 과학적 표기(`1.5e+21`) → 백엔드 Pydantic `int` 검증 충돌 위험이 있습니다.
- **개선 방안:** `i64()`/`u64()`는 `bigint` 유지, `Q` 이상 대형 숫자는 백엔드와 합의해 문자열/BigInt 직렬화로 전환.

### F-05. 타임존 불일치 (KST 고정 Naive 문자열 vs 브라우저 로컬 `new Date()`)
- **위치:**
  - `front/src/utils/dat/formatters.ts:57-79`
  - `front/src/utils/format.ts:38-67`
  - `front/src/components/Main/Dashboard.tsx:21-54`
  - `front/src/pages/MainPage.tsx:35-42`
  - `front/src/hooks/useHistoryData.ts:102-119`
- **원인:** `dotnetTicksToKstMinuteIso()`가 `.NET DateTimeKind` 비트(상위 2비트)를 무시하고 무조건 `+9h`를 더해 타임존 없는 `"YYYY-MM-DDTHH:mm:00"`를 생성합니다. UI에서는 `new Date(r.battle_date)`로 브라우저 로컬 타임존 기준 파싱을 하므로, 비-KST 환경(EN 사용자 등)에서 "오늘/어제/최근 7일" 집계가 어긋납니다.
- **개선 방안:** `DateTimeKind` 비트(`(big >> 62n) & 3n`) 확인, 명시적 오프셋(`Z` 또는 `+09:00`)으로 통일.

### F-06. `StatsCacheContext` 연쇄 재요청 & 차트 캐시 우회
- **위치:**
  - `front/src/contexts/StatsCacheContext.tsx:34-77`
  - `front/src/components/Main/TierRecordWidget.tsx:66-111`
  - `front/src/components/History/useGrowthStats.ts:32-68`
- **원인:**
  1. 캐시 getter `useCallback` deps에 state 변수가 포함되어, 응답 완료 → `setState` → 함수 참조 변경 → `TierRecordWidget`의 `useEffect` 재실행이 연쇄 발생합니다.
  2. 진행 중인 요청(in-flight promise) 중복 제거가 없어 StrictMode/동시 마운트 시 중복 API 호출이 발생합니다.
  3. `useGrowthStats.ts`는 `StatsCacheContext`를 쓰지 않고 API를 직접 호출합니다.
- **개선 방안:** 캐시 값과 in-flight promise를 `useRef`에 저장해 getter 참조를 고정(`[]` deps), `useMemo`로 Context value 메모이제이션, `useGrowthStats`도 캐시 컨텍스트 사용.

### F-07. 비동기 요청 에러 처리·취소(Abort)·Race Condition 누락
- **위치:**
  - `front/src/pages/ReportDetail.tsx:26-30`: `.catch()` 없음(404/에러 시 빈 화면), `battleDate` 변경 시 `setLoading(true)` 및 취소 가드 없음.
  - `front/src/contexts/GameDataContext.tsx:46-90`, `front/src/contexts/ReportContext.tsx:33-76`: 게스트↔로그인 전환 시 이전 느린 요청이 최신 계정 데이터를 덮어쓸 수 있음.
  - `front/src/hooks/useAutoDatSync.ts:103-104, 127-128`, `front/src/components/Modal/DatSync/useDatSyncModal.ts:157-159`, `front/src/components/Modules/PullPredictor/useModulePullPredictor.ts:142-143`: GAS `fetch()`에서 `resp.ok` 검사 및 타임아웃 부재.
- **개선 방안:** `AbortController` / 요청 ID 가드 추가, `resp.ok` 검사 및 에러 상태 UI 제공.

### F-08. 메인 스레드 블로킹 (순수 JS AES-256-CBC & BFS 경로 탐색)
- **위치:**
  - `front/src/utils/dat/tdsCrypto.ts:75-134`, `front/src/utils/datParser.ts:9-33`
  - `front/src/utils/modulePull/pathFinder.ts:47-273`, `front/src/components/Modules/PullPredictor/useModulePullPredictor.ts:169-216`
- **원인:**
  1. `aes256CbcDecrypt()`가 순수 JS 바이트 루프로 메인 스레드에서 동기 실행됩니다(백그라운드 자동 동기화 시에도 UI 정지 유발).
  2. 모듈뽑 예측의 BFS 최단 경로 탐색(최대 `10 × 300`회)과 15개 밴 매트릭스 시뮬레이션이 `useMemo` 안에서 동기 실행되어 모바일/고연쇄 설정 시 UI가 멈춥니다.
- **개선 방안:** AES 복호화는 브라우저 내장 `crypto.subtle.decrypt`로 교체, `.dat` 파싱 및 모듈뽑 BFS/매트릭스 연산은 Vite Web Worker로 분리.

### F-09. 입력 키스트로크마다 `localStorage` 쓰기 + 백그라운드 자동 동기화 발화
- **위치:** `front/src/components/Modal/DatSync/useDatSyncModal.ts:60-68`, `front/src/hooks/useAutoDatSync.ts:64-71, 208-228`
- **원인:** URL/Key 입력창의 `onChange`마다 `localStorage`에 저장하고 `GDRIVE_CONFIG_EVENT`를 발생시킵니다. 자동 동기화가 켜진 상태에서 URL을 수정하면 타이핑 도중 미완성 URL로 `fetch()`가 나갑니다.
- **개선 방안:** 명시적 "저장/연결" 버튼 클릭 또는 연결 성공 시점에만 `localStorage` 반영 및 이벤트 발송.

---

## 🟡 Medium

### F-10. `ReportListItem` 렌더 내부 컴포넌트 선언 & 모바일/데스크톱 이중 DOM 마운트
- **위치:** `front/src/components/Main/ReportListItem.tsx:31-265`
- **원인:** `MobileView`와 `DesktopView`가 `ReportListItem` 함수 내부에 선언되어 매 렌더마다 새 컴포넌트 타입으로 취급 → 전체 행 DOM이 매번 언마운트/리마운트됩니다. 또한 두 트리가 모두 DOM에 마운트되어 노드 수와 `QuickMemoPopover` 인스턴스가 2배가 됩니다.
- **개선 방안:** 두 컴포넌트를 외부로 호이스팅하거나 단일 반응형 마크업으로 통합.

### F-11. 페이지/훅 전반의 기능 및 상태 동기화 버그
- **토너먼트 필터 버그** (`front/src/hooks/useHistoryData.ts:76-80`): `r.is_tournament` 플래그를 무시하고 `r.notes?.includes('토너')`만 검사.
- **메모 텍스트 스테일 상태** (`front/src/pages/ReportDetailV2.tsx:43`): `useState(main.notes || '')`가 라우트 파라미터 변경 시 갱신되지 않음.
- **토너먼트 토글 전역 미반영** (`front/src/pages/ReportDetail.tsx:39-42`): `handleTournamentUpdated`가 로컬 state만 바꾸고 `ReportContext`를 갱신하지 않음.
- **모듈 2호기 삭제 이중 `confirm()`** (`front/src/components/Modules/ModuleDetailModal.tsx:254-262` + `front/src/hooks/useModuleDetailState.ts:139`): 삭제 버튼 클릭 시 확인 창이 연속 2번 표시됨.
- **렌더 중 `localStorage` 직접 참조** (`front/src/hooks/useModulesData.ts:59`): `useGameData().isLoggedIn` 대신 `localStorage.getItem('access_token')` 직접 조회.
- **미처리 비동기 호출** (`front/src/hooks/useStonesData.ts:141-148`): `resetAll`에서 `saveProgress`를 `await`/에러 처리 없이 호출.
- **미인증 `/api/support` 호출** (`front/src/components/Layout/SupportButton.tsx:28-32`): `fetchWithAuth` 대신 raw `fetch` 사용.

### F-12. 숫자·시간 포맷팅 엣지케이스 버그
- **위치:** `front/src/utils/format.ts:10-33, 76-92`, `front/src/utils/dat/formatters.ts:10-23`
- **문제점:**
  1. `parseDurationToHours()`가 일 단위(`1d 2h 30m 10s`)를 파싱하지 못해 24시간 초과 런의 시간당 셀/가동률 계산이 틀어짐.
  2. `formatNumber(999999)` → `"1000.00K"` 경계 반올림 버그, 음수(`-50000`) 미포맷, `1000` 미만 소수점 미반올림, `NaN`/`undefined` 가드 누락.
  3. `format.ts`(최대 `az`, 반올림)와 `dat/formatters.ts`(최대 `ap`, 버림)의 단위/반올림 규칙 불일치.

### F-13. 에러 삼킴 및 일관성 없는 에러 UX
- **위치:** `front/src/pages/ReportDetailV2.tsx:53-66`, `front/src/components/Main/QuickMemoPopover.tsx:89-91`, `front/src/hooks/useModulesData.ts:94-95, 141-142`, `front/src/components/History/useGrowthStats.ts:39-63`
- **원인:** 저장/수정 실패 시 `console.error`만 찍고 사용자 알림이나 낙관적 상태 롤백이 없습니다. 다른 곳은 `alert()`/`confirm()`(11곳)과 인라인 배너가 혼재되어 있습니다.

### F-14. 초기 번들 크기(385KB) & Context `value` 메모이제이션 누락
- **위치:** `front/src/App.tsx:9-15`, `front/src/contexts/GameDataContext.tsx:111-121`, `front/src/contexts/ReportContext.tsx:113-122`, `front/src/contexts/StatsCacheContext.tsx:70-76`
- **원인:** `ReportInputModal`, `DatSyncModal`, `AuthModal`, `useAutoDatSync`가 `App.tsx`에 정적 임포트되어 `.dat` 암호화/파서 코드가 초기 엔트리 번들(`index-*.js`, 385KB)에 포함됩니다. 3개 Context 모두 `value={{ ... }}`를 `useMemo`로 감싸지 않아 매 렌더마다 하위 구독자 전체가 리렌더됩니다.

---

## 🟢 Low

### F-15. 미사용(Dead) 코드 및 레거시 중복
- `front/src/components/History/GrowthTrendChart.tsx` (155줄): 어디에서도 임포트되지 않음 (`WeeklyStatsChart.tsx`로 대체됨).
- `front/src/api/reports.ts:74, 83`: `getHistoryView`, `getReportsByMonth` 미사용.
- `front/src/utils/dat/battleMapper.ts:46`: `applyDamageSliderNoteToReports` 미사용.
- `front/src/hooks/useStonesData.ts:52, 146`: `thetower_progress` 쓰기만 하고 읽는 곳 없음.
- `front/src/pages/ReportDetail.tsx:6`: 레거시 V1 상세 페이지가 동적 임포트가 아닌 정적 임포트됨.

### F-16. `any` 남용(285회), 동적 Tailwind 클래스 버그, 404 라우트 부재
- `front/src/` 전반에 `any` 285회(특히 `GameDataContext`, `StatsCacheContext`, `useModulesData`, `dat/*`).
- `front/src/components/Modal/SummaryModules.tsx:258`: `hover:${colors.glow}` 동적 접두사는 Tailwind JIT가 빌드 시 추출하지 못해 hover 효과가 적용되지 않음.
- `front/src/App.tsx:125-156`: `<Route path="*" ... />`가 없어 잘못된 경로 접속 시 빈 화면 표시.

### F-17. 접근성, 하드코딩 URL, 언어 전환 UX, 프로덕션 콘솔 로그
- 클릭 가능한 `<div>`/`<tr>`에 키보드 접근성(`role="button"`, `tabIndex`, `onKeyDown`) 및 모달 `role="dialog"` / `aria-modal` 부재.
- `NavBar.tsx:39-57`: 단일 키 단축키(`A, Z, X, C, V`)가 비입력 위젯과 충돌 가능.
- 외부 URL 하드코딩(`https://td-lab.pages.dev`, `https://script.google.com`).
- `front/src/locales/index.ts:14-18`: 언어 전환 시 `window.location.reload()`로 메모리 캐시(`cachedDatSave`) 및 미저장 상태 초기화.
- 프로덕션 코드에 `console.log`/`warn`/`error` 23건 잔존.

### ✅ 프론트엔드 잘된 점
- `dangerouslySetInnerHTML`, `innerHTML`, `eval` 등 XSS 싱크가 전혀 없음.
- 6개 메인 페이지 `React.lazy` 적용으로 Recharts(346KB)가 초기 번들에서 깔끔하게 분리됨.
- `utils/modulePull/*`, `utils/dat/*`, `utils/gtPlus/*` 등 도메인 순수 로직 분리 구조가 매우 깔끔함.
- `.dat` 복호화를 브라우저에서만 처리하고 `dry_run` 미리보기를 제공하는 UX 설계가 우수함.

---

# 2. 백엔드 (`back/`)

## 🔴 Critical

### B-01. SlowAPI Rate Limiter 완전 미작동 (미들웨어 미등록) + 프록시 IP 설정 부재
- **위치:** `back/main.py:24-30, 116-118`, `docker/backend.Dockerfile:23`, `docker/Caddyfile:11`
- **원인:** `Limiter(default_limits=["600/minute"])`를 `app.state.limiter`에 붙이고 예외 핸들러만 등록했으나, **`SlowAPIMiddleware`를 추가하지 않았고 개별 라우트에도 `@limiter.limit`가 없습니다.** SlowAPI에서 `default_limits`는 미들웨어 없이는 아무 동작도 하지 않습니다.
- **추가 문제:** 미들웨어를 켜더라도 Gunicorn이 Caddy 뒤에서 `--forwarded-allow-ips` 없이 동작하므로 모든 사용자가 Caddy IP 하나로 묶입니다. 또한 `--workers 2` 인메모리 저장소는 실제 한도가 2배가 됩니다.
- **개선 방안:** `SlowAPIMiddleware` 등록(또는 Caddy 레벨 rate limit 적용), `/api/auth/login`, `/api/auth/register`, `/api/support`에 엄격한 개별 제한 적용, 신뢰 프록시 헤더 설정 정리.

### B-02. `SECRET_KEY` 하드코딩 폴백 및 빈 문자열 취약점 (JWT 위조 가능)
- **위치:** `back/auth.py:23-25, 55, 76`, `docker/docker-compose.yml:20-21`
- **원인:** `os.getenv("SECRET_KEY", "secret_key_fallback")` 폴백이 있고, `docker-compose.yml`에서 `SECRET_KEY: ${SECRET_KEY}`가 미설정 시 빈 문자열 `""`로 넘어가 기본값마저 덮어씁니다. `ALGORITHM`도 허용 목록 검증이 없습니다.
- **개선 방안:** 앱 기동 시 `SECRET_KEY` 미설정 또는 32바이트 미만이면 즉시 예외로 기동 중단(fail-fast), `ALGORITHM`은 `{"HS256"}` 화이트리스트 검증.

### B-03. 클라이언트 입력(`highest_waves`) 무검증 반영으로 전역 `TierRecord` 오염 가능
- **위치:** `back/routers/reports.py:124-149`, `back/crud/report_sync.py:173-199, 281-282`, `back/schemas.py:381-385`, `back/models.py:126-130`
- **원인:** `TierRecord`는 `owner_id`가 없는 서버 전체 공용 최고기록 테이블인데, `POST /api/reports/sync-dat`가 클라이언트가 임의로 보낸 `highest_waves`를 검증(상한/실제 전투 기록 존재 여부) 없이 그대로 `TierRecord`에 기록합니다. 또한 이렇게 들어간 값은 `recalculate_tier_record`로도 정리되지 않습니다.
- **개선 방안:** 전역 `TierRecord`는 실제 저장된 `BattleMain` 기준으로만 갱신하거나, 엄격한 티어/웨이브 유효 범위 검증 및 출처(`owner_id`) 추적 추가.

### B-04. 미인증·무제한 Slack 웹훅 엔드포인트 (`POST /api/support`)
- **위치:** `back/routers/support.py:16-33`, `back/slack.py:50-82`
- **원인:** 인증 없음 + Rate Limit 미작동(B-01) + `content` 길이 제한 없음 + Slack `mrkdwn` 이스케이프 없음. 외부 누구나 운영자 Slack 채널에 무한 스팸 및 `<!channel>`, `<!here>`, 링크 인젝션이 가능합니다.
- **개선 방안:** 로그인 인증 또는 강력한 Rate Limit 적용, `Field(min_length=1, max_length=2000)` 제한, `&`, `<`, `>` 이스케이프 처리.

### B-05. `create_battle_record` 예외 삼킴으로 인한 배치 트랜잭션 데이터 오염
- **위치:** `back/crud/report.py:130-221`, `back/crud/report_sync.py:213-283`
- **원인:** `create_battle_record(..., commit=False)`의 `except Exception` 블록이 롤백 없이 `None`을 반환해 예외를 삼킵니다. `sync_dat_battle_records` 루프 중간에 1건이 실패해도 `MonthlySummary` UPSERT가 이미 실행된 채 다음 반복이 계속 돌거나 세션이 망가진 상태로 커밋될 수 있습니다.
- **개선 방안:** `commit=False`일 때는 예외를 삼키지 않고 상위로 전파해 트랜잭션 경계(`sync_dat_battle_records`)에서 전체 롤백되도록 수정.

---

## 🟠 High

### B-06. Async 이벤트 루프 블로킹 (동기 `urllib.request` & `bcrypt`)
- **위치:** `back/slack.py:31-41`, `back/routers/reports.py:33-42`, `back/cron_jobs.py:61, 68, 119, 126`, `back/auth.py:34-40`, `back/routers/auth.py:36, 53`
- **원인:**
  - `_notify_milestone_in_background()`와 `cron_jobs.py`가 `async def` 안에서 동기 `urllib.request.urlopen(timeout=10)`을 직접 호출해 Slack 지연 시 워커 이벤트 루프 전체가 최대 10초 멈춥니다.
  - `verify_password()`/`get_password_hash()`가 CPU 집약적 bcrypt를 이벤트 루프에서 직접 실행합니다.
- **개선 방안:** `slack.py`를 `httpx.AsyncClient`로 전환(또는 모든 호출을 `asyncio.to_thread`로 감싸기), bcrypt 호출도 `asyncio.to_thread`로 오프로드.

### B-07. 내부 DB 예외 문자열 400 노출 및 DB 장애를 404로 오응답
- **위치:** `back/routers/reports.py:118-121, 146-149, 276, 292, 310`, `back/crud/report.py:251-254, 271-274, 297-300`
- **원인:**
  - `create_report`/`sync_dat_reports`가 `detail=str(e)`로 원시 SQLAlchemy/MySQL 에러(쿼리·컬럼·호스트)를 클라이언트에 그대로 반환하고 서버 오류를 `400`으로 처리합니다.
  - `delete_battle_record`/`update_battle_memo`/`update_battle_tournament`는 DB 예외 시 `False`를 반환해 라우터가 `404 Report not found`로 잘못 응답합니다.
- **개선 방안:** `logging.exception`으로 서버 로그만 남기고, 클라이언트에는 정제된 에러 메시지와 올바른 HTTP 상태코드(400 vs 500) 반환.

### B-08. `sync_dat_battle_records` 순차 DB 왕복(N+1) 증폭
- **위치:** `back/crud/report_sync.py:213-283`, `back/crud/report.py:134-213`
- **원인:** 이미 중복 체크를 마친 신규 기록에 대해 건당 `SELECT BattleMain` + `MonthlySummary UPSERT` + `merge` 내부 `SELECT` 2회 + `SELECT BattleDetailV2` 등 5~7회 순차 쿼리를 날립니다. 200건 동기화 시 ~1,200회 이상 DB 왕복이 한 트랜잭션 안에서 발생하며, `_match_duplicate_reason`도 `O(N × M)` 중첩 스캔입니다.
- **개선 방안:** `MonthlySummary` 증분을 Python에서 월별로 먼저 합산(월당 1회 UPSERT), 신규 행은 벌크 INSERT(`add_all`), `existing_rows`는 `(tier, wave)` 딕셔너리 인덱싱으로 `O(1)` 조회, 배치 최대 건수 제한 추가.

### B-09. 멀티 워커 기동 레이스 & 워커 리사이클 시 스케줄러 소실
- **위치:** `back/main.py:39-105`, `docker/backend.Dockerfile:23`
- **원인:**
  1. `init_models()`와 `sync_monthly_summaries()`가 `scheduler.lock` 획득 **전**에 실행되어 `--workers 2` 기동 시 두 워커가 동시에 초기 집계 INSERT를 시도하다 PK 충돌할 수 있습니다.
  2. `--max-requests 1000`으로 메인 워커가 교체될 때 구 워커가 `scheduler.lock`을 닫기 전 신 워커가 `lifespan`을 지나가면 **모든 워커에서 스케줄러가 꺼진 상태**가 될 수 있습니다.
- **개선 방안:** DB 초기화는 별도 기동 전 스크립트로 분리, 스케줄러는 전용 프로세스/컨테이너(또는 OS cron)로 분리.

### B-10. 통계·조회·파싱 로직의 구체적 데이터 정확도 버그 (8건)
1. **목록 API에서 `total_enemies` 항상 `0`** (`back/crud/report_queries.py:9-48`, `back/crud/report_utils.py:32-55`): `QUERY_REPORTS_WITH_RATIOS`에 `m.total_enemies` 누락.
2. **주간 트렌드 첫 주 성장률 항상 `0.0`** (`back/crud/stats.py:82-156`): 기준 주차를 DB에서 조회해 놓고 루프(`range(limit, 0, -1)`)에서 계산하지 않음.
3. **`LAG()` 비교 대상 오류** (`back/crud/stats.py:24-48, 168-193`): 기록 없는 날/달을 건너뛰고 직전 "활동일/활동월"과 비교.
4. **`create_battle_record` 반환 객체 `created_at=None` & 덮어쓰기 시 `TierRecord` 미갱신** (`back/crud/report.py:160, 215`): `await db.merge(battle_main)`의 반환값을 버리고 transient 객체를 반환함.
5. **`get_max_waves`에서 `"18+"`/`"T18"` 누락** (`back/routers/max_wave.py:42-48`): `tier_str.isdigit()`만 허용해 `my_wave`가 `0`으로 표시됨.
6. **`_resolve_is_tournament`가 명시적 `False` 무시** (`back/crud/report.py:72-86`): `explicit_flag is True`만 체크해 `False`를 넘겨도 메모 키워드(`"토너"`)에 덮어씌워짐.
7. **`parse_number` 정밀도 손실 & `'ax'` 파싱 오류 & `Numeric(65,0)` 초과** (`back/parser.py:34-56`): `int(float(...) * multiplier)`가 `2^53` 초과 시 손실, `'x'` 선제 제거로 `'ax'` 파손, 최대 `10^111`이 `Numeric(65,0)` 초과. `parse_date` 실패 시 조용히 `datetime.now()` 반환.
8. **존재하지 않는 스키마 필드** (`back/schemas.py:216` vs `back/models.py:68, 137-170`): `BattleMainV2Schema.best_coins_per_minute`가 `BattleMainV2` 모델에 없어 항상 `None`.

### B-11. 타임존 혼용 (Naive KST / Naive UTC / 컨테이너 로컬)
- **위치:** `back/auth.py:87-88`, `back/models.py:34, 43, 60`, `back/cron_jobs.py:22, 79`, `back/crud/report_read.py:27-31, 108-114`, `back/crud/stats.py:13-22`, `back/routers/reports.py:258-307`
- **원인:** `last_login`(KST), `created_at`(UTC), `battle_date`(기기 로컬 KST)가 섞여 있고, 조회 경계(`get_cutoff_date`, `get_today_utc`)는 UTC로 계산되어 매일 `00:00~09:00 KST` 구간과 월초 크론(`09:00 KST == 00:00 UTC`)에서 날짜 오차가 발생합니다. 또한 `fromisoformat` 경로 파라미터에 `Z`/`+09:00`이 오면 naive DB 값과 매칭되지 않습니다.
- **개선 방안:** DB 저장 및 백엔드 계산 기준을 UTC 또는 `ZoneInfo("Asia/Seoul")`로 일관 통일하고 입력 `tzinfo` 정규화.

---

## 🟡 Medium

### B-12. DB 인덱스 순서 비효율 및 무거운 크론 조인
- **위치:** `back/models.py:17-19, 53-59, 126-130, 224-231`, `back/crud/max_wave.py:67-70`, `back/crud/report_read.py:20-24`, `back/cron_jobs.py:82-93`
- **문제점:**
  - `MonthlySummary` PK가 `(month_key, owner_id)` 순서라 `WHERE owner_id = ?` 조회 시 인덱스 선두 컬럼을 타지 못함 → `(owner_id, month_key)` 권장.
  - `BattleMain.tier` 인덱스 부재 → `recalculate_tier_record` 시 풀 테이블 스캔.
  - `BattleMain`/`BattleMainV2`/`BattleDetailV2` PK도 `owner_id`가 선두에 오는 편이 사용자별 InnoDB 페이지 지역성에 유리.
  - `report_ghost_users`의 3중 `LEFT JOIN` + `GROUP BY`는 `NOT EXISTS`로 최적화 가능.

### B-13. 요청 페이로드 및 쿼리 파라미터 상한 부재 (DoS/OOM 위험)
- **위치:** `back/routers/reports.py:50, 125, 187-220`, `back/schemas.py:381-385`, `back/routers/progress.py:30`, `back/routers/modules.py:25`
- **문제점:** `skip`/`limit`에 `Query(ge=0, le=...)` 제한 없음, `sync-dat`의 `reports` 최대 개수 및 `report_text`/`progress`/`modules` JSON 크기 제한 없음, `tournament-analysis`·`gt-plus-analysis`에 페이지네이션/`LIMIT` 없음.

### B-14. 인증 검증 미흡, 회원가입 Race Condition, 타이밍 사이드채널
- **위치:** `back/routers/auth.py:28-59`, `back/crud/user.py:17-23`, `back/schemas.py:14-19`
- **문제점:** 비밀번호 최소 4자·최대 길이(bcrypt 72바이트 트렁케이션)·`username` 최대 길이(100자) 미검증, 공백만 있는 아이디 통과, 동시 회원가입 시 `IntegrityError` 미처리(500), `login`에서 사용자 미존재 시 bcrypt 건너뛰어 타이밍으로 계정 존재 여부 유추 가능.

### B-15. `get_current_user` 내부 DB `commit()` (동시 GET 요청 시 락 경합)
- **위치:** `back/auth.py:86-93`
- **문제점:** 대시보드 진입 시 병렬 GET 요청이 동시에 들어오면 3시간 주기에 걸린 모든 요청이 동시에 `users.last_login`을 수정·커밋하며 행 락 경합을 일으킵니다.

### B-16. TOCTOU 동시성 레이스 (`TierRecord`, `UserProgress`, `UserModules`)
- **위치:** `back/crud/max_wave.py:17-42`, `back/crud/game_data.py:91-153`
- **문제점:** `SELECT` 후 `INSERT/UPDATE` 패턴이라 동시 요청 시 PK 충돌 또는 더 높은 `max_wave` 덮어쓰기(Lost Update) 가능 → MySQL `INSERT ... ON DUPLICATE KEY UPDATE` 권장.

### B-17. CORS 설정 하드코딩 & 게스트 모드 기본 계정 노출 확인
- **위치:** `back/main.py:121-135`, `back/auth.py:26, 99-117`
- **문제점:** `localhost:5173`, `http://towerreport.o-r.kr` 등이 프로덕션 코드에 하드코딩됨(환경변수로 분리 권장, `origin.towerreport.o-r.kr` 누락). `OWNER_USERNAME` 기본값 `"test"`의 메모/진행도/모듈이 비로그인 방문자에게 공개되므로 의도 여부 및 예약 계정 보호 확인 필요.

### B-18. `asyncio.create_task` 참조 누락 & `BaseHTTPMiddleware` 오버헤드
- **위치:** `back/main.py:137-155`
- **문제점:** `create_task` 반환 객체를 저장하지 않으면 GC로 태스크가 중단될 수 있음. `@app.middleware("http")` 대신 순수 ASGI 미들웨어 권장.

### B-19. 유지보수 중단 인증 패키지 & DB 연결 타임아웃 부재
- **위치:** `back/requirements.txt:11-14`, `back/database.py:26-32`
- **문제점:** `python-jose`·`passlib`(및 `bcrypt==4.0.1` 고정) → `PyJWT` + `bcrypt`/`pwdlib` 전환 권장. `connect_args={"connect_timeout": 10}` 설정 권장.

---

## 🟢 Low

### B-20. 미사용 의존성 및 죽은 V1 코드 정리
- `back/requirements.txt`: 미사용 `pymysql`, `asyncpg` 제거 가능.
- 죽은 코드: `back/parser.py:121-207`(V1 파서), `back/mappings.py:7-81, 152-192`, `back/crud/utils.py`, `back/crud/user.py:25-29`(`get_users`), `back/schemas.py:64-93, 129-132`(`BattleCreate`, `FullReportResponse`), 미사용 임포트 다수.

### B-21. `print()` 로깅, bare `except:`, 오래된 주석
- 운영 로그가 모두 `print()` → 표준 `logging` 모듈로 교체 권장.
- bare `except:` (`back/parser.py:76, 89`, `back/crud/utils.py:34`).
- 오래된 주석(`cron_jobs.py:27` PostgreSQL, `main.py:25` 300/min).

### B-22. 스키마·마이그레이션·스타일 정리
- Alembic 마이그레이션 도입(`create_all`은 기존 컬럼/인덱스 변경 불가).
- Pydantic v1 `class Config` → v2 `model_config = ConfigDict(from_attributes=True)`.
- `BattleMain` 주요 컬럼 `nullable=False`/기본값 명시, `parser_v2.py:93-106` 비탭 라인 `rsplit(' ', 1)` 취약점 개선, `tier` 형식(`"18+"` vs `"18"`) 통일.

### ✅ 백엔드 잘된 점
- SQL Injection 없음 (모든 raw SQL이 SQLAlchemy `text()` 바인딩 파라미터 사용).
- 사용자 소유 데이터 전체에 철저한 `owner_id` 스코프 적용 (IDOR 없음).
- `MonthlySummary` 사전 집계(원자적 UPSERT 적용 완료), `BattleMainV2` 수치 컬럼 분리, `joinedload` 활용 등 조회 최적화 설계가 우수함.
- `aiomysql` 풀 설정(`pool_pre_ping`, `pool_recycle`, `expire_on_commit=False`) 및 종료 시 `engine.dispose()` 정리 양호.

---

# 3. Docker & 인프라 (`docker/`, `.dockerignore`)

## 🔴 Critical

### D-01. `.dockerignore` 패턴 버그로 `front/node_modules` 전체가 매 빌드 컨텍스트에 포함됨
- **위치:** `.dockerignore:1-8`, `docker/docker-compose.yml:7-9, 28-30`
- **원인:** `docker-compose.yml`의 빌드 컨텍스트가 프로젝트 루트(`../`)인데 `.dockerignore`에 `node_modules`, `dist`만 적혀 있습니다. Docker `.dockerignore`에서 경로 접두사 없는 `node_modules`는 루트 디렉터리만 매칭하므로 **`front/node_modules`(수백 MB), `front/dist`, `back/__pycache__`, `back/.venv`, `back/scheduler.lock`이 그대로 Docker 데몬에 전송**됩니다.
- **개선 방안:**
  ```gitignore
  **/node_modules
  **/dist
  **/__pycache__
  **/*.pyc
  **/.venv
  **/venv
  .git
  .vscode
  .idea
  *.log
  **/.env*
  back/scheduler.lock
  docker/docker-compose.yml
  ```

---

## 🟠 High

### D-02. Caddy 응답 압축(`encode zstd gzip`) 누락
- **위치:** `docker/Caddyfile:1-30`
- **원인:** Caddy는 `encode` 지시어가 없으면 압축을 수행하지 않습니다. React/Recharts 번들(700KB+)과 대용량 리포트 JSON 응답이 비압축 상태로 전송됩니다.
- **개선 방안:** 사이트 블록 상단에 `encode zstd gzip` 추가 (전송량 약 65~75% 절감).

### D-03. 비해시 정적 파일까지 `immutable` 1년 캐시 적용
- **위치:** `docker/Caddyfile:14-22`
- **원인:** `@static_assets`가 `/assets/*`뿐 아니라 루트의 `*.png *.svg *.ico` 등 파일명에 해시가 없는 정적 파일까지 `Cache-Control: public, max-age=31536000, immutable`을 부여해 파일 교체 시 클라이언트 캐시 무효화가 불가능합니다.
- **개선 방안:** Vite 콘텐츠 해시가 붙는 `/assets/*`만 `immutable` 1년 캐시, 그 외 정적 파일은 짧은 `max-age` 또는 `no-cache`로 분리.

### D-04. 백엔드 컨테이너 `root` 실행 & `requirements.txt` 버전 미고정
- **위치:** `docker/backend.Dockerfile:1-23`, `back/requirements.txt:1-17`
- **원인:**
  1. `USER` 지정이 없어 컨테이너 내부 프로세스가 `root`로 실행됩니다.
  2. `requirements.txt` 대부분이 버전 미고정(`sqlalchemy[asyncio]`, `gunicorn`, `aiomysql` 등)이라 향후 재빌드 시 라이브러리 메이저 업데이트로 장애가 날 수 있습니다.
  3. `ENV PYTHONUNBUFFERED 1` 구문은 BuildKit에서 deprecated 경고가 발생합니다(`ENV PYTHONUNBUFFERED=1` 권장).
- **개선 방안:** 비루트 유저(`adduser --disabled-password appuser` + `USER appuser`) 추가, `requirements.txt` 버전 고정(lock), `ENV KEY=VALUE` 형식 적용.

### D-05. Gunicorn 프록시 헤더 누락 & 워커 리사이클–스케줄러 충돌
- **위치:** `docker/backend.Dockerfile:23`
- **원인:**
  1. `--forwarded-allow-ips`가 빠져 Caddy가 전달한 클라이언트 IP를 백엔드가 인식하지 못합니다.
  2. `--max-requests 1000` 리사이클과 파일 락 기반 APScheduler가 충돌해 크론잡이 멈출 수 있습니다(B-09 참조).
- **개선 방안:** Docker 내부 브리지 대역만 `--forwarded-allow-ips`로 신뢰 설정(또는 Caddy `X-Forwarded-For` 정리), 크론잡은 별도 경량 컨테이너/프로세스로 분리.

---

## 🟡 Medium

### D-06. `docker-compose.yml` 운영 안정성 보강 항목
- **위치:** `docker/docker-compose.yml:1-48`
- **개선 필요 항목:**
  1. **Healthcheck 부재**: `backend`에 `healthcheck` 추가 후 `frontend`의 `depends_on`을 `condition: service_healthy`로 변경.
  2. **로그 로테이션 없음**: `logging: { driver: json-file, options: { max-size: "10m", max-file: "3" } }` 추가(장기 운영 시 OCI 디스크 풀 방지).
  3. **메모리 제한 없음**: `mem_limit` 설정으로 OOM 시 호스트 보호.
  4. **필수 환경변수 강제**: `${SECRET_KEY:?SECRET_KEY is required}` 등으로 미설정 시 즉시 실패 유도.
  5. **Caddyfile 마운트**: `./Caddyfile:/etc/caddy/Caddyfile:ro` 읽기 전용 마운트(이미지 내 `COPY`와 중복되므로 운영 방식 통일).

### ✅ Docker/Caddy 잘된 점
- `frontend.Dockerfile` 멀티 스테이지 빌드(`node:20-alpine` → `caddy:2-alpine`) + `npm ci`로 최종 이미지가 매우 가볍습니다.
- 백엔드 포트(`8000`)를 호스트에 노출하지 않고 내부 브리지 네트워크로만 Caddy가 프록시하는 구조가 안전합니다.
- `Caddyfile`에 `HSTS preload`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `-Server` 및 HTTP/3(`443/udp`) 설정이 잘 갖추어져 있습니다.

---

# 4. 추천 수정 로드맵

### 1단계 — 즉시 수정 (보안·크래시·빌드/전송 효율, 작업량 작고 효과 큼)
- [ ] **Docker**: `.dockerignore` 패턴 수정 (`D-01`), `Caddyfile`에 `encode zstd gzip` 및 `/assets/*` 캐시 분리 (`D-02`, `D-03`)
- [x] **프론트**: 로그아웃 시 세션/구글드라이브 캐시 정리 (`F-01`), `SummaryModal` 훅 순서 수정 (`F-02`), GAS URL 화이트리스트 강제 (`F-03`)
- [x] **프론트**: 타이핑 중 자동 저장/동기화 방지 (`F-09`)
- [ ] **백엔드**: `SlowAPIMiddleware` 활성화 (`B-01`), `SECRET_KEY` fail-fast (`B-02`), `/api/support` 인증·길이 제한·이스케이프 (`B-04`), 전역 `TierRecord` 조작 방지 (`B-03`), `create_battle_record` 예외 전파 (`B-05`)

### 2단계 — 데이터 정확도 & 성능 개선
- [ ] **백엔드**: `total_enemies` 누락·`weekly_trends` 첫 주 성장률·`max_wave` `"18+"`·`is_tournament=False` 버그 수정 (`B-10`), 동기 Slack/bcrypt 비동기화 (`B-06`), 에러 응답 정제 (`B-07`), `sync_dat` 벌크 최적화 (`B-08`)
- [x] **프론트**: `StatsCacheContext` `useRef` 안정화 (`F-06`), `ReportDetail`·Context 에러/취소 처리 (`F-07`)
- [x] **프론트**: `ReportListItem` 외부 컴포넌트 분리 (`F-10`), `is_tournament` 필터·2호기 이중 confirm·`parseDurationToHours` 일 단위 수정 (`F-11`, `F-12`), 에러 UX·모달 지연 로드·미사용 코드/Tailwind/라우트 정리 (`F-13`~`F-17`)

### 3단계 — 아키텍처 개선 (백엔드 Go/Rust 전환 시 함께 처리 가능)
- [ ] 타임존 전면 통일 (`F-05` 프론트 제외 — LDCloud/BlueStacks/모바일 시간 차이 이슈로 유지, `B-11`)
- [x] 프론트 64비트 NRBF 파싱 정밀도 보전 (`F-04`, 백엔드 BigInt/string 직렬화 전환은 추후 검토)
- [x] AES Web Crypto API + 모듈뽑 BFS Web Worker 분리 (`F-08`)
- [ ] DB 인덱스 재정비(`MonthlySummary` PK 순서 등) 및 Alembic 마이그레이션 도입 (`B-12`, `B-22`)
- [ ] Docker 비루트·헬스체크·로그 로테이션·스케줄러 분리 (`B-09`, `D-04`, `D-05`, `D-06`)
