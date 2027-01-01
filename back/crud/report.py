"""
파일명: thetower/back/crud/report.py
용도: 전투 기록(Battle Report) 생성(V2 전용), 수정, 삭제 및 월별 요약 갱신 로직
기능: BattleMain + BattleMainV2 + BattleDetailV2 단일 트랜잭션 저장, 삭제(Cascade + 최고기록 재계산), 메모/토너 플래그 수정
"""
import logging
from datetime import datetime
from sqlalchemy import select, update, func
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.ext.asyncio import AsyncSession
from models import BattleMain, BattleMainV2, BattleDetailV2, MonthlySummary
from .max_wave import recalculate_tier_record

logger = logging.getLogger(__name__)


async def update_monthly_summary_add(
    db: AsyncSession,
    owner_id: int,
    date_obj: datetime,
    coins: int | float,
    cells: int | float,
    shards: int | float,
):
    """전투 기록 추가 시 월간 요약 대장 수치 누적 (MySQL 원자적 UPSERT)"""
    month_key = date_obj.strftime("%Y-%m")
    coins_val = int(coins or 0)
    cells_val = int(cells or 0)
    shards_val = int(shards or 0)

    stmt = mysql_insert(MonthlySummary).values(
        month_key=month_key,
        owner_id=owner_id,
        count=1,
        total_coins=coins_val,
        total_cells=cells_val,
        total_shards=shards_val,
    )
    stmt = stmt.on_duplicate_key_update(
        count=MonthlySummary.count + 1,
        total_coins=MonthlySummary.total_coins + coins_val,
        total_cells=MonthlySummary.total_cells + cells_val,
        total_shards=MonthlySummary.total_shards + shards_val,
    )
    await db.execute(stmt)


async def update_monthly_summary_remove(
    db: AsyncSession,
    owner_id: int,
    date_obj: datetime,
    coins: int | float,
    cells: int | float,
    shards: int | float,
):
    """전투 기록 삭제 또는 덮어쓰기 시 월간 요약 대장 수치 차감 (MySQL 원자적 UPDATE)"""
    month_key = date_obj.strftime("%Y-%m")
    coins_val = int(coins or 0)
    cells_val = int(cells or 0)
    shards_val = int(shards or 0)

    stmt = (
        update(MonthlySummary)
        .where(
            MonthlySummary.month_key == month_key,
            MonthlySummary.owner_id == owner_id,
        )
        .values(
            count=func.greatest(0, MonthlySummary.count - 1),
            total_coins=func.greatest(0, MonthlySummary.total_coins - coins_val),
            total_cells=func.greatest(0, MonthlySummary.total_cells - cells_val),
            total_shards=func.greatest(0, MonthlySummary.total_shards - shards_val),
        )
        .execution_options(synchronize_session=False)
    )
    await db.execute(stmt)


def _resolve_is_tournament(
    tier: str = "",
    notes: str = None,
    explicit_flag: bool = None,
) -> bool:
    """명시적 플래그(True/False) 또는 티어('+')/메모 키워드 기반으로 토너먼트 기록 여부를 판별합니다."""
    if explicit_flag is not None:
        return bool(explicit_flag)
    tier_str = str(tier or "").strip()
    if "+" in tier_str:
        return True
    notes_str = str(notes or "").strip()
    if notes_str:
        lower_notes = notes_str.lower()
        if "토너" in notes_str or "tourney" in lower_notes or "tournament" in lower_notes:
            return True
    return False


async def create_battle_record(
    db: AsyncSession,
    parsed_data: dict,
    user_id: int,
    notes: str = None,
    commit: bool = True,
    is_tournament: bool = None,
):
    """
    V2 파싱 데이터를 기반으로 새로운 전투 기록을 생성/덮어쓰기합니다. (V1 신규 등록 차단)
    - BattleMain: 주요 통계 데이터 저장 (merge를 통한 중복 처리)
    - BattleMainV2 / BattleDetailV2: V2 상세 데이터 통합 저장
    - MonthlySummary: 실시간 월간 요약 대장 갱신
    """
    main_data = dict(parsed_data.get("main") or {})
    main_v2_data = parsed_data.get("main_v2")
    detail_v2_data = parsed_data.get("detail_v2")

    # V1 입력 차단 (V2 전용 데이터 필수)
    if not main_v2_data or detail_v2_data is None:
        print(f"⚠️ [User {user_id}] V2 데이터가 누락되어 저장을 건너뜁니다.")
        return None

    # 유효성 검사: 웨이브와 적 처치수가 모두 0이면 저장하지 않음
    if main_data.get("wave", 0) == 0 and main_data.get("total_enemies", 0) == 0:
        print(f"⚠️ [User {user_id}] 유효하지 않은 데이터라 저장을 건너뜁니다.")
        return None

    if notes:
        main_data["notes"] = notes

    main_data["is_tournament"] = _resolve_is_tournament(
        tier=main_data.get("tier", ""),
        notes=main_data.get("notes"),
        explicit_flag=is_tournament,
    )

    try:
        # 1. BattleMain 저장 및 월간 요약 대장 갱신
        battle_main = BattleMain(**main_data, owner_id=user_id)
        battle_date = battle_main.battle_date

        stmt_existing_main = select(BattleMain).filter(
            BattleMain.battle_date == battle_date,
            BattleMain.owner_id == user_id,
        )
        res_existing_main = await db.execute(stmt_existing_main)
        existing_main = res_existing_main.scalars().first()

        prev_tier = None
        prev_wave = 0
        if existing_main:
            prev_tier = str(existing_main.tier or "")
            prev_wave = int(existing_main.wave or 0)
            await update_monthly_summary_remove(
                db,
                user_id,
                battle_date,
                existing_main.coin_earned or 0,
                existing_main.cells_earned or 0,
                existing_main.reroll_shards_earned or 0,
            )

        await update_monthly_summary_add(
            db,
            user_id,
            battle_date,
            battle_main.coin_earned or 0,
            battle_main.cells_earned or 0,
            battle_main.reroll_shards_earned or 0,
        )

        merged_main = await db.merge(battle_main)

        # 2. BattleMainV2 저장 (merge로 중복 처리)
        main_v2 = BattleMainV2(
            battle_date=main_v2_data.get("battle_date", battle_date),
            owner_id=user_id,
            cells_per_hour=main_v2_data.get("cells_per_hour"),
            max_wave_skip=main_v2_data.get("max_wave_skip"),
            best_skip_coins=main_v2_data.get("best_skip_coins"),
            best_skip_cells=main_v2_data.get("best_skip_cells"),
            max_smart_missile_stack=main_v2_data.get("max_smart_missile_stack"),
            max_golden_combo=main_v2_data.get("max_golden_combo"),
            best_golden_combo_coins=main_v2_data.get("best_golden_combo_coins"),
            max_inner_mine_charge=main_v2_data.get("max_inner_mine_charge"),
            golden_combo_coins=main_v2_data.get("golden_combo_coins"),
            golden_tower_coins=main_v2_data.get("golden_tower_coins"),
            wave_skip_coins=main_v2_data.get("wave_skip_coins"),
            orb_coins=main_v2_data.get("orb_coins"),
            coin_per_wave=main_v2_data.get("coin_per_wave"),
            gt_kills=main_v2_data.get("gt_kills"),
            orb_kills=main_v2_data.get("orb_kills"),
            cl_kills=main_v2_data.get("cl_kills"),
            orb_active=main_v2_data.get("orb_active"),
            bh_active=main_v2_data.get("bh_active"),
        )
        await db.merge(main_v2)

        # 3. BattleDetailV2 저장 (있으면 업데이트, 없으면 생성)
        v2_date = main_v2.battle_date
        stmt_existing_v2 = select(BattleDetailV2).filter(
            BattleDetailV2.battle_date == v2_date,
            BattleDetailV2.owner_id == user_id,
        )
        result_existing_v2 = await db.execute(stmt_existing_v2)
        existing_v2 = result_existing_v2.scalars().first()

        if existing_v2:
            existing_v2.damage_json = detail_v2_data.get("damage_json", {})
            existing_v2.utility_json = detail_v2_data.get("utility_json", {})
            existing_v2.stats_json = detail_v2_data.get("stats_json", {})
            existing_v2.enemy_json = detail_v2_data.get("enemy_json", {})
            existing_v2.coin_json = detail_v2_data.get("coin_json", {})
            existing_v2.currency_json = detail_v2_data.get("currency_json", {})
            existing_v2.kill_source_json = detail_v2_data.get("kill_source_json", {})
        else:
            detail_v2 = BattleDetailV2(
                battle_date=v2_date,
                owner_id=user_id,
                damage_json=detail_v2_data.get("damage_json", {}),
                utility_json=detail_v2_data.get("utility_json", {}),
                stats_json=detail_v2_data.get("stats_json", {}),
                enemy_json=detail_v2_data.get("enemy_json", {}),
                coin_json=detail_v2_data.get("coin_json", {}),
                currency_json=detail_v2_data.get("currency_json", {}),
                kill_source_json=detail_v2_data.get("kill_source_json", {}),
            )
            db.add(detail_v2)

        # 기존 기록을 더 낮은 웨이브 또는 다른 티어로 덮어쓴 경우 이전 티어 최고기록 재계산
        if prev_tier and (int(battle_main.wave or 0) < prev_wave or str(battle_main.tier or "") != prev_tier):
            await db.flush()
            await recalculate_tier_record(db, prev_tier, prev_wave, commit=False)

        if commit:
            await db.commit()
        return merged_main

    except Exception as e:
        if commit:
            await db.rollback()
            logger.exception("Save Error - 트랜잭션 롤백됨")
            return None
        logger.exception("Save Error - 배치 트랜잭션 예외 전파")
        raise


async def delete_battle_record(db: AsyncSession, battle_date: datetime, user_id: int) -> bool:
    """특정 전투 기록을 삭제합니다 (V1/V2 Detail은 Cascade 삭제되며, MonthlySummary 및 TierRecord 실시간 갱신)."""
    try:
        stmt = select(BattleMain).filter(
            BattleMain.battle_date == battle_date,
            BattleMain.owner_id == user_id,
        )
        result = await db.execute(stmt)
        record = result.scalars().first()
        if record:
            removed_tier = str(record.tier or "")
            removed_wave = int(record.wave or 0)

            await update_monthly_summary_remove(
                db,
                user_id,
                battle_date,
                record.coin_earned or 0,
                record.cells_earned or 0,
                record.reroll_shards_earned or 0,
            )
            await db.delete(record)
            await db.flush()

            await recalculate_tier_record(db, removed_tier, removed_wave, commit=False)

            await db.commit()
            return True
        return False
    except Exception:
        await db.rollback()
        logger.exception("Delete Error - 삭제 트랜잭션 롤백됨")
        raise


async def update_battle_memo(db: AsyncSession, battle_date: datetime, user_id: int, notes: str) -> bool:
    """특정 전투 기록의 메모를 수정합니다."""
    try:
        stmt = select(BattleMain).filter(
            BattleMain.battle_date == battle_date,
            BattleMain.owner_id == user_id,
        )
        result = await db.execute(stmt)
        record = result.scalars().first()
        if record:
            record.notes = notes
            await db.commit()
            return True
        return False
    except Exception:
        await db.rollback()
        logger.exception("Memo Update Error - 메모 수정 트랜잭션 롤백됨")
        raise


async def update_battle_tournament(
    db: AsyncSession,
    battle_date: datetime,
    user_id: int,
    is_tournament: bool,
) -> bool:
    """특정 전투 기록의 토너먼트 여부를 수정합니다."""
    try:
        stmt = select(BattleMain).filter(
            BattleMain.battle_date == battle_date,
            BattleMain.owner_id == user_id,
        )
        result = await db.execute(stmt)
        record = result.scalars().first()
        if record:
            record.is_tournament = bool(is_tournament)
            await db.commit()
            return True
        return False
    except Exception:
        await db.rollback()
        logger.exception("Tournament Toggle Error - 토너 여부 수정 롤백됨")
        raise
