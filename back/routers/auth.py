"""
파일명: thetower/back/routers/auth.py
용도: 사용자 인증(회원가입, 로그인) API 라우터 (비동기 리팩토링)
기능: 회원가입 시 유효성 검사, 로그인 시 JWT 토큰 발급
"""
import asyncio
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

import database, schemas, crud, auth
from limiter import limiter

router = APIRouter(prefix="/api/auth", tags=["auth"])

@router.post("/register", response_model=schemas.UserResponse)
@limiter.limit("10/minute")
async def register(
    request: Request,
    user: schemas.UserCreate,
    db: AsyncSession = Depends(database.get_db)
):
    """
    신규 사용자 등록(회원가입) API
    - 간단한 아이디/비밀번호(최소 4자) 정책 유지 + DB/bcrypt 상한 검증 및 동시 가입 충돌 방어
    """
    username = user.username.strip()
    if len(username) < 4:
        raise HTTPException(status_code=400, detail="아이디는 4자 이상이어야 합니다.")
    if len(username) > 100:
        raise HTTPException(status_code=400, detail="아이디는 100자 이하이어야 합니다.")
    if len(user.password) < 4:
        raise HTTPException(status_code=400, detail="비밀번호는 4자 이상이어야 합니다.")
    if len(user.password.encode("utf-8")) > 72:
        raise HTTPException(status_code=400, detail="비밀번호는 72바이트 이하이어야 합니다.")

    db_user = await crud.get_user_by_username(db, username=username)
    if db_user:
        raise HTTPException(status_code=400, detail="이미 사용 중인 아이디입니다.")

    hashed_pw = await asyncio.to_thread(auth.get_password_hash, user.password)
    normalized_user = schemas.UserCreate(username=username, password=user.password)
    try:
        new_user = await crud.create_user(db=db, user=normalized_user, hashed_password=hashed_pw)
    except IntegrityError:
        await db.rollback()
        raise HTTPException(status_code=400, detail="이미 사용 중인 아이디입니다.")

    return new_user

@router.post("/login", response_model=schemas.Token)
@limiter.limit("20/minute")
async def login(
    request: Request,
    form_data: OAuth2PasswordRequestForm = Depends(), 
    db: AsyncSession = Depends(database.get_db)
):
    """
    사용자 로그인 API
    - 아이디 및 비밀번호 검증
    - 성공 시 JWT 액세스 토큰 발급
    """
    user = await crud.get_user_by_username(db, username=form_data.username)
    password_ok = (
        await asyncio.to_thread(auth.verify_password, form_data.password, user.hashed_password)
        if user
        else False
    )
    if not user or not password_ok:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="아이디 또는 비밀번호가 잘못되었습니다.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    kst = timezone(timedelta(hours=9))
    user.last_login = datetime.now(kst).replace(tzinfo=None)
    await db.commit()
    
    access_token_expires = timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = auth.create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}