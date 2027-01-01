"""
파일명: thetower/back/limiter.py
용도: SlowAPI Rate Limiter 인스턴스, FastAPI 0.162+ 호환 전역 Rate Limit 미들웨어, 클라이언트 IP 추출 유틸리티
"""
from fastapi import Request
from fastapi.responses import JSONResponse
from limits import parse as parse_rate_limit
from slowapi import Limiter
from slowapi.util import get_remote_address
from starlette.middleware.base import BaseHTTPMiddleware


def get_client_ip(request: Request) -> str:
    """
    Caddy / Cloudflare 리버스 프록시 뒤에서도 실제 클라이언트 IP를 식별합니다.
    - CF-Connecting-IP 헤더 우선, 다음으로 X-Forwarded-For 첫 번째 IP, 마지막으로 direct peer IP 사용
    """
    cf_ip = (request.headers.get("cf-connecting-ip") or "").strip()
    if cf_ip:
        return cf_ip

    xff = (request.headers.get("x-forwarded-for") or "").strip()
    if xff:
        first_ip = xff.split(",")[0].strip()
        if first_ip:
            return first_ip

    return get_remote_address(request)


# 개별 엔드포인트 데코레이터(@limiter.limit)용 Limiter 인스턴스
limiter = Limiter(
    key_func=get_client_ip,
    default_limits=["300/minute"],
)

_GLOBAL_API_LIMIT = parse_rate_limit("300/minute")


class GlobalRateLimitMiddleware(BaseHTTPMiddleware):
    """
    FastAPI 0.162+의 _IncludedRouter 구조에서 SlowAPIMiddleware가 default_limits를 우회하는 문제를 보완하여
    모든 /api/* 엔드포인트(CORS preflight OPTIONS 제외)에 IP당 분당 300회 전역 제한을 강제합니다.
    """

    async def dispatch(self, request: Request, call_next):
        if request.method != "OPTIONS" and request.url.path.startswith("/api/"):
            client_ip = get_client_ip(request)
            if not limiter._limiter.hit(_GLOBAL_API_LIMIT, "global_api", client_ip):
                return JSONResponse(
                    status_code=429,
                    content={"detail": "요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요."},
                )
        return await call_next(request)
