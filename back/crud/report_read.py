"""
파일명: thetower/back/crud/report_read.py
용도: 전투 기록(Battle Report) 조회 전용 로직 (V1/V2 통합 조회 및 토너먼트 분석 조회)
기능: 전체 개수, 최근/목록/월별/기록실 뷰, 단일 상세(V1·V2 모두 지원), 토너 분석 조회
"""
from datetime import datetime, timedelta, timezone
from sqlalchemy import func, text, select, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload
from models import BattleMain, BattleMainV2, BattleDetailV2, MonthlySummary
from .report_queries import (
    get_recent_reports_query,
    get_history_reports_query,
    get_reports_by_month_query,
)
from .report_utils import row_to_report_dict


async def count_reports(db: AsyncSession) -> int:
    """시스템 전체의 총 전투 기록 개수를 반환합니다."""
    stmt = select(func.count(BattleMain.battle_date))
    result = await db.execute(stmt)
    return result.scalar() or 0


def get_cutoff_date():
    """최근 기록을 구분하는 기준 날짜(오늘 자정 기준 7일 전)를 반환합니다."""
    now = datetime.now(timezone.utc)
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    return midnight - timedelta(days=7)


async def get_recent_reports(db: AsyncSession, user_id: int):
    """특정 사용자의 최근 7일간 전투 기록 목록을 조회합니다."""
    cutoff_date = get_cutoff_date()
    cutoff_date_naive = cutoff_date.replace(tzinfo=None)
    sql = text(get_recent_reports_query())
    results = (await db.execute(sql, {"user_id": user_id, "cutoff_date": cutoff_date_naive})).fetchall()
    return [row_to_report_dict(row) for row in results]


async def get_history_reports(db: AsyncSession, user_id: int, skip: int = 0, limit: int = 100):
    """특정 사용자의 전체 전투 기록 목록을 페이징하여 조회합니다."""
    sql = text(get_history_reports_query())
    results = (await db.execute(sql, {"user_id": user_id, "skip": skip, "limit": limit})).fetchall()
    return [row_to_report_dict(row) for row in results]


async def get_history_view(db: AsyncSession, user_id: int):
    """
    기록실 메인 뷰 데이터를 조회합니다.
    - 최근 7일 상세 기록 + 그 이전 월별 요약 통계 (MonthlySummary 활용 최적화)
    """
    recent_reports = await get_recent_reports(db, user_id)

    stmt = (
        select(MonthlySummary)
        .filter(MonthlySummary.owner_id == user_id)
        .order_by(MonthlySummary.month_key.desc())
    )
    result = await db.execute(stmt)
    summaries = result.scalars().all()

    summary_map = {
        s.month_key: {
            "month_key": s.month_key,
            "count": s.count,
            "total_coins": int(s.total_coins or 0),
            "total_cells": int(s.total_cells or 0),
            "total_shards": int(s.total_shards or 0),
        }
        for s in summaries
    }

    for r in recent_reports:
        b_date = r.get("battle_date")
        if isinstance(b_date, str):
            b_date = datetime.fromisoformat(b_date)
        m_key = b_date.strftime("%Y-%m")

        if m_key in summary_map:
            summary_map[m_key]["count"] = max(0, summary_map[m_key]["count"] - 1)
            summary_map[m_key]["total_coins"] = max(
                0, summary_map[m_key]["total_coins"] - int(r.get("coin_earned") or 0)
            )
            summary_map[m_key]["total_cells"] = max(
                0, summary_map[m_key]["total_cells"] - int(r.get("cells_earned") or 0)
            )
            summary_map[m_key]["total_shards"] = max(
                0, summary_map[m_key]["total_shards"] - int(r.get("reroll_shards_earned") or 0)
            )

    monthly_summaries = []
    for m_key in sorted(summary_map.keys(), reverse=True):
        val = summary_map[m_key]
        if val["count"] > 0:
            monthly_summaries.append(val)

    return {"recent_reports": recent_reports, "monthly_summaries": monthly_summaries}


async def get_reports_by_month(db: AsyncSession, user_id: int, month_key: str):
    """특정 월의 전투 기록 목록을 조회합니다 (최근 7일 제외)."""
    now_utc = (
        datetime.now(timezone.utc)
        .replace(hour=0, minute=0, second=0, microsecond=0)
        .replace(tzinfo=None)
    )
    cutoff_date = now_utc - timedelta(days=7)
    start_date = datetime.strptime(f"{month_key}-01", "%Y-%m-%d")
    end_date = (start_date + timedelta(days=32)).replace(day=1)

    sql = text(get_reports_by_month_query())
    results = (
        await db.execute(
            sql,
            {"user_id": user_id, "start_date": start_date, "end_date": min(end_date, cutoff_date)},
        )
    ).fetchall()
    return [row_to_report_dict(row) for row in results]


async def get_full_report(db: AsyncSession, battle_date: datetime, user_id: int):
    """특정 시점의 전투 기록 요약(Main)과 상세(V1/V2 Detail) 데이터를 단일 쿼리로 통합 조회합니다."""
    stmt = (
        select(BattleMain)
        .options(
            joinedload(BattleMain.detail),
            joinedload(BattleMain.v2_main),
            joinedload(BattleMain.v2_detail),
        )
        .filter(BattleMain.battle_date == battle_date, BattleMain.owner_id == user_id)
    )
    result = await db.execute(stmt)
    main = result.scalars().first()
    if not main:
        return None
    return {
        "main": main,
        "detail": main.detail,
        "v2_main": main.v2_main,
        "v2_detail": main.v2_detail,
    }


async def get_tournament_analysis_reports(
    db: AsyncSession,
    user_id: int,
    tier_filter: str = "23",
):
    """
    토너먼트 분석 탭 전용 데이터를 단일 LEFT OUTER JOIN 쿼리로 조회합니다.
    - is_tournament = True 인 기록만 대상
    - tier_filter == 'all' 이면 전체 토너, 숫자(예: '23')이면 해당 티어('23', '23+', 'T23')만 필터링
    """
    stmt = (
        select(BattleMain, BattleDetailV2)
        .outerjoin(
            BattleDetailV2,
            (BattleMain.battle_date == BattleDetailV2.battle_date)
            & (BattleMain.owner_id == BattleDetailV2.owner_id),
        )
        .filter(
            BattleMain.owner_id == user_id,
            BattleMain.is_tournament == True,
        )
    )

    clean_tier = str(tier_filter or "").strip()
    if clean_tier and clean_tier.lower() != "all":
        base_tier = clean_tier.lstrip("Tt").rstrip("+")
        tier_candidates = list({clean_tier, base_tier, f"{base_tier}+", f"T{base_tier}"})
        stmt = stmt.filter(BattleMain.tier.in_(tier_candidates))

    stmt = stmt.order_by(BattleMain.battle_date.desc())
    result = await db.execute(stmt)
    rows = result.all()

    items = []
    for main, v2_detail in rows:
        items.append({
            "battle_date": main.battle_date,
            "tier": str(main.tier or ""),
            "wave": int(main.wave or 0),
            "game_time": str(main.game_time or ""),
            "real_time": str(main.real_time or ""),
            "killer": str(main.killer or ""),
            "damage_dealt": str(main.damage_dealt or "0"),
            "damage_taken": str(main.damage_taken or "0"),
            "total_enemies": int(main.total_enemies or 0),
            "notes": main.notes,
            "is_tournament": bool(main.is_tournament),
            "damage_json": (v2_detail.damage_json or {}) if v2_detail else {},
            "utility_json": (v2_detail.utility_json or {}) if v2_detail else {},
            "stats_json": (v2_detail.stats_json or {}) if v2_detail else {},
            "enemy_json": (v2_detail.enemy_json or {}) if v2_detail else {},
            "kill_source_json": (v2_detail.kill_source_json or {}) if v2_detail else {},
        })
    return items


async def get_gt_plus_analysis_reports(db: AsyncSession, user_id: int):
    """
    골타플(Golden Tower+) · 뎀슬(Damage Slider) 분석 탭 전용 초경량 조회 함수입니다.
    - BattleDetailV2 JSON JOIN 없이 BattleMain + BattleMainV2 사전 파싱 숫자 컬럼만 직접 조회
    - 골든 콤보 기록(max_golden_combo, best_golden_combo_coins, golden_combo_coins 중 하나 이상 > 0)이 있는 V2 판만 SQL 레벨 필터링
    """
    stmt = (
        select(
            BattleMain.battle_date,
            BattleMain.tier,
            BattleMain.wave,
            BattleMain.game_time,
            BattleMain.real_time,
            BattleMain.coin_earned,
            BattleMain.coins_per_hour,
            BattleMain.total_enemies,
            BattleMain.death_wave_kills,
            BattleMain.golden_bot_kills,
            BattleMain.notes,
            BattleMain.is_tournament,
            BattleMainV2.cells_per_hour,
            BattleMainV2.max_golden_combo,
            BattleMainV2.best_golden_combo_coins,
            BattleMainV2.golden_combo_coins,
            BattleMainV2.golden_tower_coins,
            BattleMainV2.wave_skip_coins,
            BattleMainV2.orb_coins,
            BattleMainV2.coin_per_wave,
            BattleMainV2.gt_kills,
            BattleMainV2.orb_kills,
            BattleMainV2.cl_kills,
            BattleMainV2.orb_active,
            BattleMainV2.bh_active,
        )
        .join(
            BattleMainV2,
            (BattleMain.battle_date == BattleMainV2.battle_date)
            & (BattleMain.owner_id == BattleMainV2.owner_id),
        )
        .filter(
            BattleMain.owner_id == user_id,
            or_(
                BattleMainV2.max_golden_combo > 0,
                BattleMainV2.best_golden_combo_coins > 0,
                BattleMainV2.golden_combo_coins > 0,
            ),
        )
        .order_by(BattleMain.battle_date.desc())
    )

    result = await db.execute(stmt)
    rows = result.all()

    return [
        {
            "battle_date": row.battle_date,
            "tier": str(row.tier or ""),
            "wave": int(row.wave or 0),
            "game_time": str(row.game_time or ""),
            "real_time": str(row.real_time or ""),
            "coin_earned": int(row.coin_earned or 0),
            "coins_per_hour": int(row.coins_per_hour or 0),
            "total_enemies": int(row.total_enemies or 0),
            "notes": row.notes,
            "is_tournament": bool(row.is_tournament),
            "max_golden_combo": int(row.max_golden_combo or 0),
            "best_golden_combo_coins": int(row.best_golden_combo_coins or 0),
            "golden_combo_coins": int(row.golden_combo_coins or 0),
            "golden_tower_coins": int(row.golden_tower_coins or 0),
            "gt_kills": int(row.gt_kills or 0),
            "cells_per_hour": int(row.cells_per_hour or 0),
            "wave_skip_coins": int(row.wave_skip_coins or 0),
            "orb_coins": int(row.orb_coins or 0),
            "coin_per_wave": int(row.coin_per_wave or 0),
            "orb_kills": int(row.orb_kills or 0),
            "cl_kills": int(row.cl_kills or 0),
            "orb_active": int(row.orb_active or 0),
            "bh_active": int(row.bh_active or 0),
            "dw_active": int(row.death_wave_kills or 0),
            "gb_active": int(row.golden_bot_kills or 0),
        }
        for row in rows
    ]
