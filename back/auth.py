"""
파일명: thetower/back/auth.py
용도: JWT 기반 인증 처리 및 비밀번호 해싱 설정 (비동기 리팩토링)
기능: 토큰 생성, 비밀번호 검증, 현재 사용자 식별 미들웨어
"""
import os
from datetime import datetime, timedelta, timezone
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import or_, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import set_committed_value
from dotenv import load_dotenv

import crud
from database import get_db
from models import User

# 환경 변수 로드
load_dotenv()

# JWT 설정 (미설정·빈 문자열·약한 기본값 차단)
ALLOWED_ALGORITHMS = {"HS256", "HS384", "HS512"}

SECRET_KEY = (os.getenv("SECRET_KEY") or "").strip()
if not SECRET_KEY or SECRET_KEY == "secret_key_fallback" or len(SECRET_KEY) < 16:
    raise RuntimeError(
        "SECRET_KEY 환경변수가 설정되지 않았거나 안전하지 않습니다 (최소 16자 이상 필요)."
    )

ALGORITHM = (os.getenv("ALGORITHM") or "HS256").strip()
if ALGORITHM not in ALLOWED_ALGORITHMS:
    raise RuntimeError(f"허용되지 않은 JWT ALGORITHM입니다: {ALGORITHM}")

ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES") or 30)
OWNER_USERNAME = (os.getenv("OWNER_USERNAME") or "test").strip()

# 비밀번호 해싱 설정 (Bcrypt)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
# OAuth2 스키마 설정 (로그인 엔드포인트 지정)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

def verify_password(plain_password, hashed_password):
    """평문 비밀번호와 해싱된 비밀번호를 비교하여 일치 여부 반환"""
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password):
    """비밀번호를 Bcrypt 알고리즘으로 해싱"""
    return pwd_context.hash(password)

def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    """
    JWT 액세스 토큰 생성
    :param data: 토큰에 포함할 페이로드 데이터
    :param expires_delta: 토큰 만료 시간 (기본 15분)
    :return: 인코딩된 JWT 토큰
    """
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=15)
    
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(
    token: str = Depends(oauth2_scheme), 
    db: AsyncSession = Depends(get_db)
):
    """
    액세스 토큰을 검증하여 현재 로그인한 사용자 객체를 반환하는 의존성 함수
    :param token: 요청 헤더에서 추출된 JWT 토큰
    :param db: DB 세션
    :return: models.User 객체
    :raises HTTPException: 인증 실패 시 401 에러 발생
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="자격 증명을 검증할 수 없습니다.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        # 토큰 디코딩 및 검증
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username: str = payload.get("sub")
        if username is None:
            raise credentials_exception
    except JWTError:
        raise credentials_exception
    
    # DB에서 사용자 조회 (비동기 await 추가 및 AsyncSession 적용)
    user = await crud.get_user_by_username(db, username=username)
    if user is None:
        raise credentials_exception

    # 마지막 로그인 기록이 없거나 3시간 이상 경과한 경우 조건부 원자적 UPDATE (병렬 GET 요청 시 락 경합 최소화)
    kst = timezone(timedelta(hours=9))
    now = datetime.now(kst).replace(tzinfo=None)
    threshold = now - timedelta(hours=3)
    if user.last_login is None or user.last_login <= threshold:
        stmt_touch = (
            update(User)
            .where(
                User.id == user.id,
                or_(User.last_login.is_(None), User.last_login <= threshold),
            )
            .values(last_login=now)
            .execution_options(synchronize_session=False)
        )
        res_touch = await db.execute(stmt_touch)
        if res_touch.rowcount and res_touch.rowcount > 0:
            await db.commit()
            set_committed_value(user, "last_login", now)

    return user

async def get_current_or_guest_user(
    token: Optional[str] = Depends(oauth2_scheme_optional),
    db: AsyncSession = Depends(get_db)
):
    """
    조회(GET) 전용 의존성 함수:
    - 토큰이 있으면 검증하여 현재 로그인한 사용자를 반환합니다. (만료/위조된 토큰은 401 반환)
    - 토큰이 없으면(비로그인 둘러보기 모드) 환경변수 OWNER_USERNAME 계정을 반환합니다.
    """
    if token:
        return await get_current_user(token=token, db=db)

    owner_user = await crud.get_user_by_username(db, username=OWNER_USERNAME)
    if owner_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="기본 둘러보기 계정(OWNER_USERNAME)을 찾을 수 없습니다.",
        )
    return owner_user