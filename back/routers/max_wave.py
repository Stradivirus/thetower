"""
파일명: thetower/back/routers/max_wave.py
용도: 티어별 최고 웨이브 기록 조회 API 라우터 (비동기 리팩토링)
기능: 전 서버 최고 기록과 내 최고 기록을 병합하여 반환
"""
import re
from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select
import database, schemas, models
from crud import max_wave
from auth import get_current_or_guest_user 

router = APIRouter(
    prefix="/api",
    tags=["max_wave"],
)

@router.get("/max-waves", response_model=List[schemas.TierRecordSchema])
async def get_max_waves(
    db: AsyncSession = Depends(database.get_db),
    current_user: models.User = Depends(get_current_or_guest_user)
):
    """
    티어별 서버 전체 최고 기록과 로그인한 사용자의 개인 최고 기록을 조회하여 반환합니다.
    - 서버 전체 기록: TierRecord 테이블에서 조회
    - 개인 최고 기록: BattleMain 테이블에서 사용자 ID로 그룹화하여 최대 웨이브 추출
    """
    
    # 1. 서버 전체 최고 기록 조회
    global_records = await max_wave.get_all_tier_records(db)
    global_map = {r.tier: r.max_wave for r in global_records}

    # 2. 내 개인 최고 기록 집계 (SQLAlchemy 2.0 비동기 쿼리)
    stmt = (
        select(
            models.BattleMain.tier,
            func.max(models.BattleMain.wave)
        )
        .filter(models.BattleMain.owner_id == current_user.id)
        .group_by(models.BattleMain.tier)
    )
    result = await db.execute(stmt)
    my_records_query = result.all()

    my_map = {}
    for tier_str, wave_val in my_records_query:
        if not tier_str or wave_val is None:
            continue
        m = re.search(r"\d+", str(tier_str))
        if m:
            t_num = int(m.group(0))
            w_num = int(wave_val)
            my_map[t_num] = max(my_map.get(t_num, 0), w_num)

    # 3. 데이터 병합 (티어 기준으로 서버 기록과 개인 기록 매칭)
    all_tiers = set(global_map.keys()) | set(my_map.keys())
    
    result = []
    for t in sorted(all_tiers):
        result.append({
            "tier": t,
            "max_wave": global_map.get(t, 0),
            "my_wave": my_map.get(t, 0)
        })
        
    return result