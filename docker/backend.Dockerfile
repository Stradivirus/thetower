# 파일명: thetower/docker/backend.Dockerfile
# 용도: MySQL (Oracle MySQL HeatWave) 기반 FastAPI 백엔드 애플리케이션 빌드 및 실행 환경 설정
# 특징: Python 3.12 slim 기반, 비루트 사용자(appuser) 실행, 내장 Healthcheck 및 프록시 헤더 지원

FROM python:3.12-slim

# 파이썬 출력 버퍼링 비활성화 (BuildKit 표준 KEY=VALUE 문법)
ENV PYTHONUNBUFFERED=1
ENV APP_HOME=/app

WORKDIR $APP_HOME

# 비루트 실행 계정 생성
RUN adduser --disabled-password --gecos "" --no-create-home appuser

# 의존성 파일 복사 및 설치 (캐시 최적화를 위해 먼저 수행)
COPY back/requirements.txt $APP_HOME/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# MySQL 백엔드 소스 코드 복사 및 실행 계정 소유권 부여 (scheduler.lock 생성 권한 포함)
COPY --chown=appuser:appuser back/ $APP_HOME/back/

WORKDIR $APP_HOME/back
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/', timeout=3)" || exit 1

# Gunicorn을 사용하여 FastAPI 애플리케이션 실행 (Caddy 내부 프록시 헤더 신뢰)
CMD ["gunicorn", "main:app", "--workers", "2", "--worker-class", "uvicorn.workers.UvicornWorker", "--max-requests", "1000", "--max-requests-jitter", "100", "--forwarded-allow-ips", "*", "--bind", "0.0.0.0:8000"]
