"""
파일명: thetower/back/crud/report.py
용도: 전투 기록(Battle Report) 생성(V2 전용), 수정, 삭제 및 월별 요약 갱신 로직
기능: BattleMain + BattleMainV2 + BattleDetailV2 단일 트랜잭션 저장, 삭제(Cascade + 최고기록 재계산), 메모/토너 플래그 수정
"""
from datetime import datetime, timedelta
import re
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from models import BattleMain, BattleMainV2, BattleDetailV2, MonthlySummary, TierRecord
from .max_wave import recalculate_tier_record, update_tier_record


async def update_monthly_summary_add(
    db: AsyncSession,
    owner_id: int,
    date_obj: datetime,
    coins: float,
    cells: float,
    shards: float,
):
    """전투 기록 추가 시 월간 요약 대장 수치 누적"""
    month_key = date_obj.strftime("%Y-%m")
    stmt = select(MonthlySummary).filter(
        MonthlySummary.month_key == month_key,
        MonthlySummary.owner_id == owner_id,
    )
    res = await db.execute(stmt)
    summary = res.scalars().first()

    if summary:
        summary.count += 1
        summary.total_coins += coins
        summary.total_cells += cells
        summary.total_shards += shards
    else:
        summary = MonthlySummary(
            month_key=month_key,
            owner_id=owner_id,
            count=1,
            total_coins=coins,
            total_cells=cells,
            total_shards=shards,
        )
        db.add(summary)


async def update_monthly_summary_remove(
    db: AsyncSession,
    owner_id: int,
    date_obj: datetime,
    coins: float,
    cells: float,
    shards: float,
):
    """전투 기록 삭제 또는 덮어쓰기 시 월간 요약 대장 수치 차감"""
    month_key = date_obj.strftime("%Y-%m")
    stmt = select(MonthlySummary).filter(
        MonthlySummary.month_key == month_key,
        MonthlySummary.owner_id == owner_id,
    )
    res = await db.execute(stmt)
    summary = res.scalars().first()

    if summary:
        summary.count = max(0, summary.count - 1)
        summary.total_coins = max(0, summary.total_coins - coins)
        summary.total_cells = max(0, summary.total_cells - cells)
        summary.total_shards = max(0, summary.total_shards - shards)


def _resolve_is_tournament(
    tier: str = "",
    notes: str = None,
    explicit_flag: bool = None,
) -> bool:
    """명시적 플래그 또는 티어('+')/메모 키워드 기반으로 토너먼트 기록 여부를 판별합니다."""
    if explicit_flag is True:
        return True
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

        if existing_main:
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

        await db.merge(battle_main)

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

        if commit:
            await db.commit()
        return battle_main

    except Exception as e:
        if commit:
            await db.rollback()
        print(f"❌ [Save Error] 트랜잭션 롤백됨: {e}")
        return None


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
    except Exception as e:
        await db.rollback()
        print(f"❌ [Delete Error] 삭제 트랜잭션 롤백됨: {e}")
        return False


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
    except Exception as e:
        await db.rollback()
        print(f"❌ [Memo Update Error] 메모 수정 트랜잭션 롤백됨: {e}")
        return False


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
    except Exception as e:
        await db.rollback()
        print(f"❌ [Tournament Toggle Error] 토너 여부 수정 롤백됨: {e}")
        return False


def _normalize_tier_num(tier_val: str) -> str:
    """티어 문자열에서 숫자 부분만 추출해 정규화합니다 (예: 'T18', '18+' -> '18')."""
    m = re.search(r"\d+", str(tier_val or ""))
    return m.group(0) if m else str(tier_val or "").strip()


def _is_close_number(a: float, b: float, rel_tol: float = 0.02, abs_tol: float = 1000.0) -> bool:
    """텍스트 리포트 반올림(예: 4.61Q vs 4613614486225669000)을 감안한 수치 유사성 판정."""
    diff = abs(float(a or 0) - float(b or 0))
    return diff <= max(abs_tol, max(abs(float(a or 0)), abs(float(b or 0))) * rel_tol)


def _match_duplicate_reason(existing_rows: list, incoming_dt: datetime, item: dict) -> str | None:
    """
    기존 기록 목록에서 중복 여부를 판별합니다.
    1) exact_or_near_time: ±2분 이내 + 동일 티어 + 동일 웨이브
    2) timezone_shift_match: LDCloud↔BlueStacks 기기 시간대 차이(±24시간 이내) 대응 —
       동일 티어 + 동일 웨이브 + (동일 real_time 또는 코인·적 수 2% 이내 일치)
    """
    in_tier = _normalize_tier_num(item.get("tier", ""))
    in_wave = int(item.get("wave") or 0)
    in_real = str(item.get("real_time") or "").strip()
    in_coins = float(item.get("coin_earned") or 0)
    in_enemies = float(item.get("total_enemies") or 0)

    for ex in existing_rows:
        ex_dt = ex["battle_date"]
        if _normalize_tier_num(ex["tier"]) != in_tier:
            continue
        if int(ex["wave"] or 0) != in_wave:
            continue

        delta_sec = abs((ex_dt - incoming_dt).total_seconds())
        if delta_sec <= 120:
            return "exact_or_near_time"

        # 기기 시간대 차이(LDCloud UTC vs BlueStacks KST 등, ±24시간) 중복 판정
        if delta_sec <= 86400:
            ex_real = str(ex.get("real_time") or "").strip()
            if in_real and ex_real and in_real == ex_real:
                return "timezone_shift_match"
            if (
                in_coins > 0
                and _is_close_number(ex.get("coin_earned", 0), in_coins, rel_tol=0.02, abs_tol=1000.0)
                and _is_close_number(ex.get("total_enemies", 0), in_enemies, rel_tol=0.01, abs_tol=20.0)
            ):
                return "timezone_shift_match"

    return None


async def sync_dat_battle_records(
    db: AsyncSession,
    user_id: int,
    reports: list[dict],
    highest_waves: dict[int, int] | None = None,
    dry_run: bool = False,
) -> dict:
    """
    playerInfo.dat에서 추출한 전투 기록과 티어 최고 기록을 일괄 동기화합니다.
    - dry_run=True: DB를 변경하지 않고 신규/중복 건수 및 티어 갱신 예정 건수만 반환
    - dry_run=False: 신규 기록만 단일 트랜잭션으로 저장하고 MonthlySummary/TierRecord 갱신
    """
    parsed_items = []
    skipped_items = []

    for raw in reports:
        date_str = str(raw.get("battle_date") or "").strip()
        try:
            dt = datetime.fromisoformat(date_str).replace(tzinfo=None, second=0, microsecond=0)
        except ValueError:
            skipped_items.append({
                "battle_date": date_str,
                "tier": str(raw.get("tier") or ""),
                "wave": int(raw.get("wave") or 0),
                "reason": "invalid",
            })
            continue

        wave_val = int(raw.get("wave") or 0)
        enemies_val = int(raw.get("total_enemies") or 0)
        if wave_val <= 0 and enemies_val <= 0:
            skipped_items.append({
                "battle_date": dt.isoformat(),
                "tier": str(raw.get("tier") or ""),
                "wave": wave_val,
                "reason": "invalid",
            })
            continue

        parsed_items.append((dt, raw))

    # 날짜 오름차순 정렬 (월별 요약·동일 배치 중복 체크 안정성)
    parsed_items.sort(key=lambda pair: pair[0])

    existing_rows = []
    if parsed_items:
        min_dt = parsed_items[0][0] - timedelta(hours=26)
        max_dt = parsed_items[-1][0] + timedelta(hours=26)
        stmt_existing = select(
            BattleMain.battle_date,
            BattleMain.tier,
            BattleMain.wave,
            BattleMain.real_time,
            BattleMain.coin_earned,
            BattleMain.total_enemies,
        ).filter(
            BattleMain.owner_id == user_id,
            BattleMain.battle_date >= min_dt,
            BattleMain.battle_date <= max_dt,
        )
        res_existing = await db.execute(stmt_existing)
        for row in res_existing.all():
            existing_rows.append({
                "battle_date": row.battle_date,
                "tier": row.tier,
                "wave": row.wave,
                "real_time": row.real_time,
                "coin_earned": row.coin_earned or 0,
                "total_enemies": row.total_enemies or 0,
            })

    to_insert = []
    for dt, item in parsed_items:
        dup_reason = _match_duplicate_reason(existing_rows, dt, item)
        if dup_reason:
            skipped_items.append({
                "battle_date": dt.isoformat(),
                "tier": str(item.get("tier") or ""),
                "wave": int(item.get("wave") or 0),
                "reason": dup_reason,
            })
            continue

        # 동일 battle_date PK 충돌이 다른 티어/웨이브로 발생한 극단적 경우 1분 이동 방지 대신 스킵
        if any(ex["battle_date"] == dt for ex in existing_rows):
            skipped_items.append({
                "battle_date": dt.isoformat(),
                "tier": str(item.get("tier") or ""),
                "wave": int(item.get("wave") or 0),
                "reason": "exact_or_near_time",
            })
            continue

        to_insert.append((dt, item))
        existing_rows.append({
            "battle_date": dt,
            "tier": item.get("tier", ""),
            "wave": item.get("wave", 0),
            "real_time": item.get("real_time", ""),
            "coin_earned": item.get("coin_earned", 0),
            "total_enemies": item.get("total_enemies", 0),
        })

    # 티어 최고 기록 후보 병합 (highest_waves + 신규 전투 기록)
    candidate_tiers: dict[int, int] = {}
    for k, v in (highest_waves or {}).items():
        try:
            t_num = int(k)
            w_num = int(v)
            if t_num > 0 and w_num > 0:
                candidate_tiers[t_num] = max(candidate_tiers.get(t_num, 0), w_num)
        except (TypeError, ValueError):
            continue

    for _, item in to_insert:
        t_str = _normalize_tier_num(item.get("tier", ""))
        w_num = int(item.get("wave") or 0)
        if t_str.isdigit() and w_num > 0:
            t_num = int(t_str)
            candidate_tiers[t_num] = max(candidate_tiers.get(t_num, 0), w_num)

    tier_updated_count = 0
    tiers_to_update: list[tuple[int, int]] = []
    if candidate_tiers:
        res_tiers = await db.execute(select(TierRecord))
        current_tiers = {r.tier: int(r.max_wave or 0) for r in res_tiers.scalars().all()}
        for t_num, w_num in sorted(candidate_tiers.items()):
            if w_num > current_tiers.get(t_num, 0):
                tiers_to_update.append((t_num, w_num))
        tier_updated_count = len(tiers_to_update)

    inserted_dates: list[str] = []

    if dry_run:
        inserted_dates = [dt.isoformat() for dt, _ in to_insert]
        return {
            "dry_run": True,
            "total_received": len(reports),
            "inserted_count": len(to_insert),
            "skipped_count": len(skipped_items),
            "tier_updated_count": tier_updated_count,
            "inserted_dates": inserted_dates,
            "skipped_items": skipped_items,
        }

    try:
        for dt, item in to_insert:
            parsed_data = {
                "main": {
                    "battle_date": dt,
                    "tier": _normalize_tier_num(item.get("tier", "1")) or "1",
                    "wave": int(item.get("wave") or 0),
                    "game_time": str(item.get("game_time") or ""),
                    "real_time": str(item.get("real_time") or ""),
                    "coin_earned": int(item.get("coin_earned") or 0),
                    "coins_per_hour": int(item.get("coins_per_hour") or 0),
                    "cells_earned": int(item.get("cells_earned") or 0),
                    "reroll_shards_earned": int(item.get("reroll_shards_earned") or 0),
                    "best_coins_per_minute": int(item.get("best_coins_per_minute") or 0),
                    "killer": str(item.get("killer") or ""),
                    "damage_dealt": str(item.get("damage_dealt") or "0"),
                    "damage_taken": str(item.get("damage_taken") or "0"),
                    "total_enemies": int(item.get("total_enemies") or 0),
                    "death_wave_kills": int(item.get("death_wave_kills") or 0),
                    "spotlight_kills": int(item.get("spotlight_kills") or 0),
                    "golden_bot_kills": int(item.get("golden_bot_kills") or 0),
                    "top_damages": list(item.get("top_damages") or []),
                },
                "main_v2": {
                    "battle_date": dt,
                    "cells_per_hour": int(item.get("cells_per_hour") or 0),
                    "max_wave_skip": int(item.get("max_wave_skip") or 0),
                    "best_skip_coins": int(item.get("best_skip_coins") or 0),
                    "best_skip_cells": int(item.get("best_skip_cells") or 0),
                    "max_smart_missile_stack": int(item.get("max_smart_missile_stack") or 0),
                    "max_golden_combo": int(item.get("max_golden_combo") or 0),
                    "best_golden_combo_coins": int(item.get("best_golden_combo_coins") or 0),
                    "max_inner_mine_charge": int(item.get("max_inner_mine_charge") or 0),
                    "golden_combo_coins": int(item.get("golden_combo_coins") or 0),
                    "golden_tower_coins": int(item.get("golden_tower_coins") or 0),
                    "wave_skip_coins": int(item.get("wave_skip_coins") or 0),
                    "orb_coins": int(item.get("orb_coins") or 0),
                    "coin_per_wave": int(item.get("coin_per_wave") or 0),
                    "gt_kills": int(item.get("gt_kills") or 0),
                    "orb_kills": int(item.get("orb_kills") or 0),
                    "cl_kills": int(item.get("cl_kills") or 0),
                    "orb_active": int(item.get("orb_active") or 0),
                    "bh_active": int(item.get("bh_active") or 0),
                },
                "detail_v2": {
                    "battle_date": dt,
                    "damage_json": item.get("damage_json") or {},
                    "utility_json": item.get("utility_json") or {},
                    "stats_json": item.get("stats_json") or {},
                    "enemy_json": item.get("enemy_json") or {},
                    "coin_json": item.get("coin_json") or {},
                    "currency_json": item.get("currency_json") or {},
                    "kill_source_json": item.get("kill_source_json") or {},
                },
            }
            created = await create_battle_record(
                db,
                parsed_data,
                user_id,
                notes=item.get("notes"),
                commit=False,
                is_tournament=bool(item.get("is_tournament", False)),
            )
            if created:
                inserted_dates.append(dt.isoformat())

        for t_num, w_num in tiers_to_update:
            await update_tier_record(db, tier=t_num, wave=w_num, commit=False)

        await db.commit()
        return {
            "dry_run": False,
            "total_received": len(reports),
            "inserted_count": len(inserted_dates),
            "skipped_count": len(skipped_items),
            "tier_updated_count": tier_updated_count,
            "inserted_dates": inserted_dates,
            "skipped_items": skipped_items,
        }
    except Exception as e:
        await db.rollback()
        print(f"❌ [Dat Sync Error] 일괄 동기화 롤백됨: {e}")
        raise
