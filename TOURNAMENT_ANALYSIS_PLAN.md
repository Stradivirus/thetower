# The Tower Analytics — 분석 탭 및 신화 토너(T23+) 함대 분석 설계서

- **작성일:** 2026-12-06
- **대상 프로젝트:** `/home/work/thetower`
- **1차 목표:** `분석` 탭(`/analysis`) 신설 및 V2 전투 기록 기반 **신화 리그(T23+) 토너 함대 딜 분석** 구현 (옵션 A: `.dat` 없이 기록 데이터만으로 분석)
- **2차 예정:** 동일 `분석` 탭 내 **골타플(Golden Tower+) 분석** 서브 탭 추가

---

## 1. 배경 및 핵심 분석 근거

`playerInfo(2).dat`, TD Lab(`libil2cpp.so` v28.3/v29) 게임 공식, 그리고 `thetower` DB의 실제 신화 토너 기록(`W30 ~ W79`)을 교차 분석한 결과 확인된 핵심 사항입니다.

1. **T23 일반 vs T23+ (신화 리그 6, `tourn = true`)의 큰 격차**
   - 신화 토너(`T23+`)는 일반 T23 대비 적 체력이 **8배 ~ 35배** 더 높습니다.
   - 스폰 규칙: **W5부터 10웨이브마다 함대 3척씩** 출현 (`W5, W15, W25, W35, W45...`).
   - **Lv1 바닥 체력(`eff W1`)**조차 함대 1척이 **`11.21ac`**이며, W40(`eff W29`) 기준 **`19.17ad`**, W50(`eff W36`) 기준 **`41.73ad`**입니다.
2. **신화 토너에서 기존 딜 분석 UI의 한계**
   - 기존 상세 페이지의 대미지 분석은 **함대 면역 딜원(오브 · 죽음의 광선 · 블랙홀)**이 전체의 90% 이상을 차지해, 정작 함대에게 들어간 유효 딜이 묻힙니다.
   - 신화 토너에서는 순수 깡딜(CL · 투사체)과 함대 바닥 체력(`11.21ac`) 사이의 격차가 수십만 배 이상 벌어지므로, **%/즉사/처형 계열(`전자`, `공격 칩`, `사형 선고`, `가시`)**과 **실측 깡딜**을 분리해 봐야 실제 성적 차이(예: `궤도 증강` 유무, `과전하` 사망 패턴)가 명확히 보입니다.
3. **전투 기록(V2)만으로 자동 산출 가능한 정량 지표**
   - V2 리포트에 이미 `웨이브`, `적 체력 레벨 건너뜀`, `게임 시간`, `함대 3종 처치 수`, `소스별 딜량/타격 수`, `사형 선고 표식 수`, `생존 자원(죽저/보호막/핵/SW/DM)`이 모두 저장되어 있어, **별도 세이브 파일 없이도 정밀 정량 분석과 규칙 기반 자동 진단**이 가능합니다.

---

## 2. 네비게이션 및 화면 구조

### 상단 네비게이션 (`NavBar.tsx`)
기존 `메인`과 `기록실` 사이에 **`분석`** 탭을 배치합니다.

```text
메인 (/)  →  분석 (/analysis)  →  기록실 (/history)  →  모듈 (/modules)  →  스톤 (/stones)
```

### `/analysis` 페이지 내부 서브 탭 (`AnalysisPage.tsx`)
향후 분석 기능 확장을 고려해 상단 서브 탭 구조로 구성합니다.

- **`토너 분석`** *(1차 구현 · 기본 활성)*: 신화 리그(`T23+`) 토너 기록 종합 및 판별 함대 딜 정밀 분석
- **`골타플 분석`** *(2차 예정)*: 준비 중 플레이스홀더 배치 후 추후 골든 콤보/GT+ 효율 분석 연결

---

## 3. DB 변경 계획 (MySQL `thetower`)

기존에는 `notes` 텍스트(`"토너"`, `"토너 - 궤도감프"` 등)로만 토너 기록을 구분했으나, 전용 탭 조회 성능과 데이터 정합성을 위해 `battle_mains`에 전용 boolean 컬럼을 추가합니다.

### 3.1 스키마 마이그레이션 SQL
```sql
ALTER TABLE battle_mains
  ADD COLUMN is_tournament TINYINT(1) NOT NULL DEFAULT 0;

CREATE INDEX idx_owner_tournament_date
  ON battle_mains (owner_id, is_tournament, battle_date);
```

### 3.2 기존 토너 기록 1회 백필 SQL
```sql
UPDATE battle_mains
SET is_tournament = 1
WHERE tier LIKE '%+%'
   OR notes LIKE '%토너%'
   OR LOWER(notes) LIKE '%tourney%'
   OR LOWER(notes) LIKE '%tournament%';
```

---

## 4. 백엔드 설계 (`thetower/back/`)

### 4.1 수정 대상 파일
| 파일 | 변경 내용 |
| :--- | :--- |
| `back/models.py` | `BattleMain.is_tournament = Column(Boolean, default=False, nullable=False)` 및 복합 인덱스 추가 |
| `back/schemas.py` | `BattleMainResponse`에 `is_tournament: bool = False` 추가 / 신규 `TournamentAnalysisItem` 응답 스키마 추가 |
| `back/crud/report.py` | 저장 시 `is_tournament` 판별 및 반영 / `get_tournament_analysis_reports()` (단일 JOIN) 및 `update_battle_tournament()` 추가 |
| `back/crud/report_queries.py` | 목록 조회 쿼리에 `m.is_tournament` 컬럼 포함 |
| `back/crud/report_utils.py` | `row_to_report_dict()`에 `is_tournament` 매핑 추가 |
| `back/routers/reports.py` | `POST /api/reports/` 확장 + 신규 엔드포인트 2개 추가 |

### 4.2 API 명세

1. **`POST /api/reports/` (기존 확장)**
   - 추가 폼 파라미터: `is_tournament: Optional[bool] = Form(None)`
   - 자동 판별 규칙:
     - 명시적으로 `is_tournament=True`로 전달되면 `True`
     - 미전달(`None`) 또는 `False`여도 `tier`에 `+`가 포함되거나(`23+` 등) `notes`에 `토너`/`tourney`/`tournament`가 포함되면 자동 `True`로 보정
2. **`GET /api/reports/tournament-analysis` (신규)**
   - 쿼리 파라미터: `tier: Optional[str] = "23"` *(기본 신화 리그 `23` / `23+`, `"all"` 전달 시 전체 토너)*
   - 동작: `BattleMain` + `BattleDetailV2`를 **단일 `OUTER JOIN` 1회 쿼리**로 조회하여 N+1 요청 방지
   - 반환 항목: `battle_date`, `tier`, `wave`, `game_time`, `real_time`, `killer`, `damage_dealt`, `damage_taken`, `total_enemies`, `notes`, `is_tournament`, `damage_json`, `enemy_json`, `stats_json`, `utility_json`, `kill_source_json`
3. **`PUT /api/reports/{battle_date}/tournament` (신규)**
   - 폼 파라미터: `is_tournament: bool = Form(...)`
   - 동작: 상세 페이지에서 잘못 체크되거나 누락된 기록의 토너 여부를 1클릭으로 수정

---

## 5. 프론트엔드 설계 (`thetower/front/`)

### 5.1 토너 입력 및 수정 UX (3중 연동)
1. **우측 퀵 메모 `토너` 클릭 (`ReportQuickNotes.tsx` + `ReportInputModal.tsx`)**
   - 현재 활성 슬롯의 `isTournament = true` 자동 설정 + 메모에 `토너` 자동 입력
   - 이후 메모 뒤에 `- 궤도감프` 등 세팅 내용을 덧붙여도 `isTournament = true` 유지
2. **슬롯 카드 자체 `🏆 토너` 토글 (`ReportSlotCard.tsx`)**
   - 모바일에서는 우측 퀵 메모 사이드바가 숨겨지므로 각 슬롯 카드 하단에 작은 `🏆 토너` 토글 배치
   - 토글 ON 시 `isTournament = true` 설정 (메모가 비어있으면 `토너` 자동 기입, OFF 시 `notes === '토너'`인 경우만 비움)
3. **상세 페이지 토너 배지/토글 (`ReportDetailV2.tsx`)**
   - 헤더에 `🏆 토너` 배지 표시 및 로그인 사용자 1클릭 토글 지원 (`PUT /api/reports/{battle_date}/tournament`)

### 5.2 신화 토너(T23+) 함대 분석 엔진 (`front/src/utils/mythicFleetAnalysis.ts`)

1. **T23+ (`tourn = true`) 게임 내부 공식 내장**
   - 유효 웨이브: `effWave = Math.max(1, wave - healthLevelSkips)`
   - 종료 시점 함대 1척 HP: `enemyHealth(effWave, 23, true) * 20`
   - 펄서 수확기 Lv1 바닥 함대 HP: `enemyHealth(1, 23, true) * 20` (`≈ 11.21ac`)
   - 신화 리그 스폰 공식(`W5부터 10w마다 3척`): `expectedFleets = wave < 5 ? 0 : (Math.floor((wave - 5) / 10) + 1) * 3`
   - 실제 처치 함대: `overcharge + commander + saboteur`
2. **함대 유효 딜 3분류 분해**
   - **함대 면역 딜 (제외/참고 표기):** `오브`, `죽음의 광선`, `블랙홀`
   - **함대 핵심 % / 즉사 딜:** `전자(궤도 증강)`, `공격 칩`, `투사체(사형 선고 포함)`, `가시(파괴 공작원 한정)`
   - **순수 깡딜 실측치:** `연쇄 번개(CL)`, `스마트 미사일`, `유독성 늪`, `방어구 가르기`, `죽음의 파동`, `지뢰`, `내부 지뢰`, `화염 봇`
3. **파생 지표 계산**
   - 게임 시간(`d / h / m / s` 전체 지원) → 초 환산 후 **실측 평균 깡딜 DPS**(`총 깡딜 ÷ 게임 시간 초`) 및 **CL 타격당 평균 딜**(`CL 딜 ÷ CL 타격 수`)
   - **바닥 체력 대비 깡딜 격차:** `lv1FleetHp / (rawDps * 10)` (10초 집중 사격 시 바닥 체력 대비 비중 및 부족 배수)
   - **전자 타격당 평균 딜:** `전자 딜 ÷ 궤도 증강 타격 수`
   - **공격 칩 타격당 평균 딜:** `공격 칩 딜 ÷ 공격 칩 타격 수`
   - **사형 선고 발동률:** `사형 선고 처치 수 ÷ 적 합계 × 100%`
4. **규칙 기반 자동 진단 배지 생성**
   - `전자 딜 === 0 && 궤도 증강 타격 === 0` → **[경고] 궤도 증강 미장착 감지 (% 딜 공백)**
   - `전자 딜 > 0 && 공격 칩 딜 > 0` → **[양호] 전자 + 공격 칩 처형 콤보 가동**
   - `실측 깡딜 10초 비중 < 1% (vs Lv1 바닥 11.21ac)` → **[진단] 깡딜 처치 불가 구간 (격차 N배) — %딜·처형·생존 집중 권장**
   - `사망 원인 === '과전하'` → **[병목] 과전하 사망 — 생존 자원 소모량(`죽저/보호막/핵/SW/DM`) 요약 표시**
   - `직전 토너 기록 대비 변화` → 웨이브 증감, 전자/공격 칩 딜 변화율 자동 비교

### 5.3 UI 구성 (`front/src/components/Analysis/TournamentAnalysisTab.tsx`)

1. **상단 요약 KPI (4카드)**
   - 신화 토너 총 판수 / 최고·평균 웨이브 / 최다 사망 원인(`과전하 OO%`) / 평균 함대 처치 수
2. **신화 토너 추이 차트 (Recharts)**
   - X축: 날짜 / Y축(좌): 도달 웨이브 / Y축(우): 처치 함대 수
   - 툴팁에 사망 원인, 전자·공격 칩·CL 딜, 세팅 메모 표시
3. **선택한 판 정밀 함대 딜 분석 패널** *(기본: 최신 판 선택, 테이블 행 클릭 시 즉시 전환)*
   - 종료 유효 웨이브 함대 HP vs Lv1 바닥 HP(`11.21ac`) vs 예상 스폰/실제 처치 함대
   - 함대 유효 딜 분해 바 (`%/즉사` vs `실측 깡딜`, 면역 딜 별도 접이식 표기)
   - 핵심 지표 그리드: 전자 타당 딜 · 공격 칩 타당 딜 · 사형 선고 비율 · 실측 CL DPS · 바닥 체력 대비 격차
   - 생존 자원 소모 칩(`죽음 저항`, `에너지 보호막`, `핵무기`, `세컨드 윈드`, `데몬 모드`) + **자동 진단 인사이트 카드**
4. **신화 토너 판별 비교 테이블**
   - 컬럼: 날짜 · 웨이브(유효W) · 처치자 · 함대(과/지/파) · 전자 · 공격 칩 · 투사체 · CL · 메모 · 원본 리포트 링크(`/report/:date`)

---

## 6. 구현 순서 및 검증 체크리스트

1. **DB 마이그레이션**: `battle_mains.is_tournament` 컬럼·인덱스 생성 및 기존 토너 기록 백필 확인
2. **백엔드 구현**: `models.py` → `schemas.py` → `crud/` → `routers/reports.py` 반영 후 API 응답 확인
3. **프론트엔드 구현**:
   - API/타입 (`api/reports.ts`, `types/report.ts`) 및 다국어 키 (`locales/`) 추가
   - 입력/상세 토너 연동 (`ReportSlotCard`, `ReportInputModal`, `ReportQuickNotes`, `ReportDetailV2`)
   - 분석 엔진 및 UI (`utils/mythicFleetAnalysis.ts`, `pages/AnalysisPage.tsx`, `components/Analysis/TournamentAnalysisTab.tsx`)
   - 라우팅/네비게이션 (`App.tsx`, `NavBar.tsx`) 연결
4. **검증**:
   - 기존 DB의 `test` 계정 T23 토너 기록(`W40`, `W50`, `W79`)이 `GET /api/reports/tournament-analysis`로 정상 조회되는지 확인
   - 프론트엔드 프로덕션 빌드 (`npm run build`) 타입·번들 에러 0 확인
   - 신규 리포트 입력 시 `토너` 퀵메모/토글 동작 및 저장 후 자동 반영 확인

---

## 7. 향후 2차 확장 예정

- **`골타플 분석` 서브 탭 (`AnalysisPage.tsx`)**: `v2_main`의 `max_golden_combo`, `best_golden_combo_coins` 및 `coin_json`의 `골든 콤보` 코인 비중을 활용한 GT+ 효율/추이 분석 추가
- **(필요 시 선택 확장)** `playerInfo.dat` 브라우저 로컬 업로드 연동으로 이론 PEAK DPS 및 함대 연구 레벨 자동 진단 추가
