"""
파일명: thetower/back/main.py
용도: FastAPI 애플리케이션 생성 및 초기 설정 (라우터 등록, 미들웨어, 스케줄러)
특징: APScheduler를 활용한 백그라운드 작업 관리 및 fcntl을 이용한 멀티 워커 중복 실행 방지
"""
import fcntl
import os
import time
import asyncio
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from database import engine, Base
from routers import reports, auth, progress, modules, support
from routers import max_wave as max_wave_router
from contextlib import asynccontextmanager
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from cron_jobs import report_monthly_stats, report_ghost_users
from slack import send_slack_notification

from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from limiter import limiter, GlobalRateLimitMiddleware

from sqlalchemy import text

# 테이블 생성 함수 (비동기)
async def init_models():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

# 기존 데이터 월별 요약 테이블 마이그레이션
async def sync_monthly_summaries():
    async with engine.begin() as conn:
        # 먼저 테이블이 비어 있는지 확인
        result = await conn.execute(text("SELECT COUNT(*) FROM monthly_summaries"))
        count = result.scalar() or 0
        if count == 0:
            print("[System] 🔄 monthly_summaries 테이블 마이그레이션 집계 시작...")
            await conn.execute(text("""
                INSERT IGNORE INTO monthly_summaries (owner_id, month_key, count, total_coins, total_cells, total_shards)
                SELECT 
                    owner_id,
                    DATE_FORMAT(battle_date, '%Y-%m') as month_key,
                    COUNT(*) as count,
                    COALESCE(SUM(coin_earned), 0) as total_coins,
                    COALESCE(SUM(cells_earned), 0) as total_cells,
                    COALESCE(SUM(reroll_shards_earned), 0) as total_shards
                FROM battle_mains
                GROUP BY owner_id, DATE_FORMAT(battle_date, '%Y-%m')
            """))
            print("[System] 🔄 monthly_summaries 테이블 마이그레이션 완료!")

# 백그라운드 스케줄러 인스턴스 (비동기)
scheduler = AsyncIOScheduler()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    FastAPI 애플리케이션 수명 주기 관리
    - 서버 시작 시: 파일 잠금 획득 워커만 테이블 초기화·마이그레이션·스케줄러 등록 수행
    - 서버 종료 시: 스케줄러 및 DB 커넥션 풀 정리
    """
    # 1. 파일 잠금 (Lock) - 멀티 워커 기동 레이스 및 스케줄러 중복 실행 방지
    #    BlockingIOError만 락 실패로 간주하여 init_models()/sync_monthly_summaries()의 DB 네트워크 오류를 삼키지 않도록 분리
    lock_file = open("scheduler.lock", "w")
    has_lock = False
    try:
        fcntl.lockf(lock_file, fcntl.LOCK_EX | fcntl.LOCK_NB)
        has_lock = True
    except BlockingIOError:
        print("[System] Sub Worker: 스케줄러 이미 실행 중 -> Pass")

    if has_lock:
        # 잠금을 획득한 메인 워커에서만 테이블 생성 및 초기 요약 마이그레이션 수행
        await init_models()
        await sync_monthly_summaries()

        # --- [스케줄러 등록] 잠금을 획득한 메인 워커만 실행 ---
        # Job 1: 월간 결산 (매월 1일 09:00 KST)
        trigger_stats = CronTrigger(day=1, hour=9, minute=0, timezone="Asia/Seoul")
        scheduler.add_job(report_monthly_stats, trigger_stats, id="monthly_stats")

        # Job 2: 유령 계정 체크 (매월 1일 09:05 KST)
        trigger_ghost = CronTrigger(day=1, hour=9, minute=5, timezone="Asia/Seoul")
        scheduler.add_job(report_ghost_users, trigger_ghost, id="ghost_check")

        scheduler.start()
        print("[System] 👑 Main Worker: 스케줄러 가동됨 (매월 1일 09:00/09:05)")

    yield  # 서버 실행 중 (API 요청 수신 가능 상태)
    
    # 서버 종료 시 리소스 정리
    if scheduler.running:
        scheduler.shutdown()
    lock_file.close()

    await engine.dispose()
    print("[System] DB Connection Pool Disposed")

# FastAPI 앱 객체 생성
app = FastAPI(title="The Tower Battle Reports API", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(GlobalRateLimitMiddleware)

# CORS 미들웨어 설정 (CORS_ORIGINS 환경변수로 쉼표 구분 오버라이드 지원)
_default_cors_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://towerreport.o-r.kr",
    "https://towerreport.o-r.kr",
    "https://origin.towerreport.o-r.kr",
    "http://localhost",
    "http://frontend",
]
_env_cors = os.getenv("CORS_ORIGINS", "").strip()
_cors_origins = [o.strip() for o in _env_cors.split(",") if o.strip()] if _env_cors else _default_cors_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# fire-and-forget 백그라운드 태스크 GC 방지용 참조 집합
_background_tasks: set[asyncio.Task] = set()

@app.middleware("http")
async def add_process_time_header(request: Request, call_next):
    """
    API 응답 시간을 측정하고 5초(5000ms) 초과 시 슬랙 알림을 보냅니다.
    """
    start_time = time.perf_counter()
    response = await call_next(request)
    process_time = (time.perf_counter() - start_time) * 1000  # 밀리초 단위
    
    # 응답 헤더에 소요 시간 추가 (디버깅용)
    response.headers["X-Process-Time"] = f"{process_time:.2f}ms"

    # 5000ms 초과 시 슬랙 알림 (태스크 참조 유지로 GC 중단 방지)
    if process_time > 5000:
        path = request.url.path
        method = request.method
        msg = f"⏱️ *Slow API Alert*\n- *Path*: {method} {path}\n- *Duration*: {process_time:.2f}ms (Limit: 5000ms)"
        task = asyncio.create_task(asyncio.to_thread(send_slack_notification, msg))
        _background_tasks.add(task)
        task.add_done_callback(_background_tasks.discard)
        
    return response

# 기능별 라우터 등록
app.include_router(auth.router)
app.include_router(reports.router)
app.include_router(progress.router)
app.include_router(modules.router)
app.include_router(support.router)
app.include_router(max_wave_router.router)

@app.get("/")
def root():
    """헬스 체크용 엔드포인트"""
    return {"message": "The Tower Battle Reports API"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000, proxy_headers=True, forwarded_allow_ips="*")
