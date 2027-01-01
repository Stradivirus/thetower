"""
파일명: thetower/back/limiter.py
용도: SlowAPI Rate Limiter 인스턴스 및 리버스 프록시(Caddy/Cloudflare) 환경 클라이언트 IP 추출 유틸리티
"""
from fastapi import Request
from slowapi import Limiter
from slowapi.util import get_remote_address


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


# 전역 기본 Rate Limit: IP당 분당 300회 (민감 엔드포인트는 라우터에서 더 엄격하게 별도 지정)
limiter = Limiter(
    key_func=get_client_ip,
    default_limits=["300/minute"],
)
