"""
파일명: thetower/back/routers/reports.py
용도: 전투 기록(Battle Report) 관련 API 라우터 (비동기 리팩토링)
기능: 리포트 생성(텍스트 파싱), 조회(최근/목록/통계/상세), 최고 기록 연동 및 삭제
"""
import asyncio
import logging
from fastapi import APIRouter, Depends, HTTPException, Form, BackgroundTasks, Query, Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from database import get_db, SessionLocal
from schemas import (
    BattleMainResponse,
    FullReportV2Response,
    WeeklyStatsResponse,
    WeeklyTrendResponse,
    MonthlyTrendResponse,
    HistoryViewResponse,
    TournamentAnalysisItem,
    GtPlusAnalysisItem,
    DatSyncRequest,
    DatSyncResponse
)
import crud
from crud import max_wave as max_wave_crud
from crud.report_sync import MAX_VALID_TIER, MAX_VALID_WAVE
from parser_v2 import is_v2, parse_battle_report_v2
from datetime import datetime
from typing import List, Optional
from models import User
from auth import get_current_user, get_current_or_guest_user, OWNER_USERNAME
from limiter import limiter
import slack
import re

router = APIRouter(prefix="/api/reports", tags=["reports"])
logger = logging.getLogger(__name__)

async def _notify_milestone_in_background():
    """백그라운드에서 전체 전투 기록 개수를 확인하고 50건 단위일 때 Slack 알림을 전송합니다."""
    try:
        async with SessionLocal() as bg_db:
            total_count = await crud.count_reports(bg_db)
            if total_count > 0 and total_count % 50 == 0:
                msg = f"⚔️ [New Record] {total_count}번째 전투 기록이 등록되었습니다!"
                await asyncio.to_thread(slack.send_slack_notification, msg)
    except Exception:
        logger.exception("Milestone notification error")

# =================================================================
# 1. 생성 (POST) - 리포트 텍스트 파싱 및 저장
# =================================================================

@router.post("/", response_model=BattleMainResponse)
@limiter.limit("60/minute")
async def create_report(
    request: Request,
    report_text: str = Form(...),
    notes: Optional[str] = Form(None),
    is_tournament: Optional[bool] = Form(None),
    background_tasks: BackgroundTasks = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    텍스트 형식의 전투 리포트를 파싱하여 DB에 저장합니다.
    - [변경] V2 포맷만 저장을 허용합니다. (V1은 더 이상 저장하지 않음)
    - V1 포맷 업로드 시 400 에러를 반환합니다.
    - V2: BattleMain + BattleMainV2 + BattleDetailV2 저장 (단일 트랜잭션 커밋)
    - 티어별 서버 최고 기록 갱신 시도
    - 50건 단위 기록 발생 시 Slack 알림 전송 (Background Task)
    """
    try:
        if len(report_text) > 200_000:
            raise HTTPException(status_code=400, detail="리포트 텍스트 크기가 허용 한도를 초과했습니다.")

        # 1. 버전 감지 및 파싱
        is_v2_report = is_v2(report_text)
        if not is_v2_report:
            # V1 리포트는 저장을 차단하고 에러 메시지 반환
            raise HTTPException(
                status_code=400, 
                detail="V1 포맷 리포트는 더 이상 지원하지 않습니다. 최신 버전의 게임 리포트를 사용해 주세요."
            )

        parsed_data = parse_battle_report_v2(report_text)

        # BattleMain + BattleMainV2 + BattleDetailV2 단일 호출 저장 (단일 트랜잭션 커밋)
        result = await crud.create_battle_record(
            db,
            parsed_data,
            current_user.id,
            notes,
            commit=False,
            is_tournament=is_tournament
        )

        if not result:
            await db.rollback()
            print(f"⚠️ [User {current_user.id}] Invalid data, skipping save.")
            raise HTTPException(status_code=400, detail="Invalid data provided or data skipped")

        # 2. 서버 최고 기록(Max Wave) 갱신 시도
        try:
            main_data = parsed_data.get('main', {})
            tier_str = str(main_data.get('tier', '1'))
            tier_match = re.search(r'\d+', tier_str)
            tier_val = int(tier_match.group()) if tier_match else 0
            wave_val = int(main_data.get('wave', 0))

            if 1 <= tier_val <= MAX_VALID_TIER and 1 <= wave_val <= MAX_VALID_WAVE:
                await max_wave_crud.update_tier_record(db, tier=tier_val, wave=wave_val, commit=False)
        except Exception as e:
            print(f"Max Wave Update Skipped: {e}")

        # 단일 트랜잭션 커밋 수행
        await db.commit()

        # 4. 알림 전송 (50건 단위 - 카운트 조회 포함 백그라운드 처리)
        if background_tasks:
            background_tasks.add_task(_notify_milestone_in_background)

        return result

    except HTTPException:
        await db.rollback()
        raise
    except ValueError as e:
        await db.rollback()
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        await db.rollback()
        logger.exception("Report Creation Error")
        raise HTTPException(status_code=500, detail="리포트 저장 중 서버 오류가 발생했습니다.")


@router.post("/sync-dat", response_model=DatSyncResponse)
@limiter.limit("30/minute")
async def sync_dat_reports(
    request: Request,
    payload: DatSyncRequest,
    background_tasks: BackgroundTasks = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    playerInfo.dat에서 파싱된 전투 기록(battleHistory) 및 티어 최고 기록을 일괄 동기화합니다.
    - dry_run=True 시 DB를 수정하지 않고 신규/중복 건수만 미리 계산하여 반환합니다.
    - ±2분 동일 티어/웨이브 및 ±24시간 기기 시간대 차이(동일 티어/웨이브/실시간) 중복을 자동 방지합니다.
    """
    try:
        report_dicts = [item.model_dump() for item in payload.reports]
        result = await crud.sync_dat_battle_records(
            db=db,
            user_id=current_user.id,
            reports=report_dicts,
            highest_waves=payload.highest_waves,
            dry_run=payload.dry_run,
            allow_highest_waves=(current_user.username == OWNER_USERNAME),
        )
        if not payload.dry_run and result.get("inserted_count", 0) > 0 and background_tasks:
            background_tasks.add_task(_notify_milestone_in_background)
        return result
    except HTTPException:
        raise
    except IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="동일한 기록의 동기화가 동시에 진행 중입니다. 잠시 후 다시 시도해 주세요.",
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception:
        logger.exception("Dat Sync Error")
        raise HTTPException(status_code=500, detail="동기화 처리 중 서버 오류가 발생했습니다.")

# =================================================================
# 2. 통계 및 목록 조회
# =================================================================

@router.get("/view", response_model=HistoryViewResponse)
async def get_history_view_api(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """기록실 메인 화면을 위한 최근 기록 및 월별 요약 데이터를 조회합니다."""
    return await crud.get_history_view(db, current_user.id)

@router.get("/month/{month_key}", response_model=List[BattleMainResponse])
async def get_reports_by_month_api(
    month_key: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """특정 월에 해당하는 전투 기록 목록을 조회합니다."""
    try:
        datetime.strptime(month_key, "%Y-%m")
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid month format. Use YYYY-MM")

    return await crud.get_reports_by_month(db, current_user.id, month_key)

@router.get("/recent", response_model=List[BattleMainResponse])
async def get_recent_reports(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """최근 7일간의 전투 기록 목록을 조회합니다."""
    return await crud.get_recent_reports(db, current_user.id)

@router.get("/history", response_model=List[BattleMainResponse])
async def get_history_reports(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=10000),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """사용자의 전체 전투 기록을 페이징하여 조회합니다."""
    return await crud.get_history_reports(db, current_user.id, skip=skip, limit=limit)

@router.get("/weekly-stats", response_model=WeeklyStatsResponse)
async def get_weekly_stats_api(
    limit: int = Query(7, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """최근 N일간의 일간 통계 데이터를 조회합니다. (기본 7일)"""
    return await crud.get_weekly_stats(db, current_user.id, limit=limit)

@router.get("/weekly-trends", response_model=WeeklyTrendResponse)
async def get_weekly_trends_api(
    limit: int = Query(8, ge=1, le=52),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """최근 N주간의 주간 트렌드 데이터를 조회합니다. (기본 8주)"""
    return await crud.get_weekly_trends(db, current_user.id, limit=limit)

@router.get("/monthly-trends", response_model=MonthlyTrendResponse)
async def get_monthly_trends_api(
    limit: int = Query(6, ge=1, le=60),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """최근 N개월간의 월간 트렌드 데이터를 조회합니다. (기본 6개월)"""
    return await crud.get_monthly_trends(db, current_user.id, limit=limit)

@router.get("/tournament-analysis", response_model=List[TournamentAnalysisItem])
async def get_tournament_analysis_api(
    tier: str = "23",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """
    토너먼트 분석 탭 전용 데이터를 단일 JOIN 쿼리로 조회합니다.
    - 기본값: 신화 리그 (tier='23' -> 23 / 23+ 포함)
    - tier='all' 전달 시 전체 토너먼트 기록 반환
    """
    return await crud.get_tournament_analysis_reports(db, current_user.id, tier_filter=tier)

@router.get("/gt-plus-analysis", response_model=List[GtPlusAnalysisItem])
async def get_gt_plus_analysis_api(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """
    골타플(Golden Tower+) · 뎀슬 분석 탭 전용 초경량 데이터를 조회합니다.
    - BattleDetailV2 JSON JOIN 없이 BattleMain + BattleMainV2 숫자 컬럼만 직접 반환
    """
    return await crud.get_gt_plus_analysis_reports(db, current_user.id)

# =================================================================
# 3. 상세 조회 및 삭제
# =================================================================

@router.get("/{battle_date}", response_model=FullReportV2Response)
async def get_report_detail(
    battle_date: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """
    특정 전투 기록의 상세 데이터를 단일 JOIN 쿼리로 조회합니다.
    - V1: main + detail 반환
    - V2: main + v2_main + v2_detail 반환 (detail은 None)
    """
    try:
        date_obj = datetime.fromisoformat(battle_date)
        report = await crud.get_full_report(db, date_obj, current_user.id)
        if not report:
            raise HTTPException(status_code=404, detail="Report not found")

        return report

    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")

@router.delete("/{battle_date}")
async def delete_report(
    battle_date: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """전투 기록을 삭제합니다. (V2 데이터는 CASCADE로 자동 삭제)"""
    try:
        date_obj = datetime.fromisoformat(battle_date)
        success = await crud.delete_battle_record(db, date_obj, current_user.id)
        if not success:
            raise HTTPException(status_code=404, detail="Report not found")
        return {"status": "success", "message": "Record deleted successfully"}
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    except HTTPException:
        raise
    except Exception:
        logger.exception("Delete Report Error")
        raise HTTPException(status_code=500, detail="기록 삭제 중 서버 오류가 발생했습니다.")

@router.put("/{battle_date}/memo")
async def update_memo(
    battle_date: str,
    notes: str = Form(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """특정 전투 기록의 메모를 수정합니다."""
    try:
        date_obj = datetime.fromisoformat(battle_date)
        success = await crud.update_battle_memo(db, date_obj, current_user.id, notes)
        if not success:
            raise HTTPException(status_code=404, detail="Report not found")
        return {"status": "success", "message": "Memo updated successfully"}
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    except HTTPException:
        raise
    except Exception:
        logger.exception("Update Memo Error")
        raise HTTPException(status_code=500, detail="메모 수정 중 서버 오류가 발생했습니다.")

@router.put("/{battle_date}/tournament")
async def update_tournament_flag(
    battle_date: str,
    is_tournament: bool = Form(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """특정 전투 기록의 토너먼트 여부를 수정합니다."""
    try:
        date_obj = datetime.fromisoformat(battle_date)
        success = await crud.update_battle_tournament(db, date_obj, current_user.id, is_tournament)
        if not success:
            raise HTTPException(status_code=404, detail="Report not found")
        return {"status": "success", "is_tournament": bool(is_tournament)}
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    except HTTPException:
        raise
    except Exception:
        logger.exception("Update Tournament Flag Error")
        raise HTTPException(status_code=500, detail="토너먼트 여부 수정 중 서버 오류가 발생했습니다.")