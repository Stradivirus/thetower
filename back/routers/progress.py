"""
파일명: thetower/back/routers/progress.py
용도: 사용자 게임 진행도(카드, UW 등) 관리 API 라우터 (비동기 리팩토링)
기능: 내 진행도 조회 및 동기화(저장)
"""
from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession
from database import get_db
import schemas, crud
from limiter import limiter
from models import User
from auth import get_current_user, get_current_or_guest_user

router = APIRouter(prefix="/api/progress", tags=["progress"])

@router.get("/", response_model=schemas.ProgressResponse)
async def get_progress(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_or_guest_user)
):
    """현재 로그인한 사용자의 게임 진행도 데이터를 조회합니다."""
    progress = await crud.get_user_progress(db, current_user.id)
    if not progress:
        return {"progress_json": {}}
    return {
        "progress_json": crud.merge_progress_columns(progress),
        "updated_at": progress.updated_at,
    }

@router.post("/", response_model=schemas.ProgressResponse)
@limiter.limit("60/minute")
async def save_progress(
    request: Request,
    data: schemas.ProgressBase,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """사용자의 게임 진행도 데이터를 업데이트(저장)합니다."""
    progress = await crud.update_user_progress(db, current_user.id, data.progress_json)
    return {
        "progress_json": crud.merge_progress_columns(progress),
        "updated_at": progress.updated_at,
    }