"""
파일명: thetower/back/routers/support.py
용도: 사용자 문의 및 지원 관련 API 라우터 (비동기 최적화)
기능: 사용자의 문의 내용을 받아 슬랙(Slack)으로 비동기 스레드 전송
"""
import asyncio
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from auth import get_current_user
from limiter import limiter
from models import User
from slack import send_inquiry

router = APIRouter(
    prefix="/api/support",
    tags=["support"]
)


class InquiryRequest(BaseModel):
    """문의 요청 데이터 모델 (최대 2,000자 제한)"""
    content: str = Field(..., min_length=1, max_length=2000)


@router.post("")
@limiter.limit("5/minute")
async def create_inquiry(
    request: Request,
    payload: InquiryRequest,
    current_user: User = Depends(get_current_user),
):
    """
    사용자 문의 접수 API (로그인 필수 + IP당 분당 5회 제한)
    - 프론트엔드에서 받은 문의 내용을 슬랙 채널로 비동기 스레드 전송합니다.
    """
    cleaned = payload.content.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="내용을 입력해주세요.")

    await asyncio.to_thread(send_inquiry, cleaned, current_user.username)

    return {"message": "문의가 성공적으로 접수되었습니다."}