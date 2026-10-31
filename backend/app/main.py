import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import engine
from app.core.exceptions import register_exception_handlers
from app.jobs.scheduler import create_scheduler
from app.routers import applications, auth, cvs, health

API_PREFIX = "/api/v1"


logging.basicConfig(
    level=settings.log_level, format="%(asctime)s %(levelname)-8s %(name)s: %(message)s"
)
# APScheduler logs every single run at INFO: keep only its warnings and errors.
logging.getLogger("apscheduler").setLevel(logging.WARNING)


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler = create_scheduler()
    scheduler.start()  # must start inside the running event loop
    yield
    scheduler.shutdown(wait=False)  # stop jobs first, then close DB connections
    await engine.dispose()


app = FastAPI(title="Job Tracker API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=False,  # token goes in the Authorization header, not cookies
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
    expose_headers=["Content-Disposition"],  # lets the frontend read CV download names
)

register_exception_handlers(app)

app.include_router(health.router, prefix=API_PREFIX)
app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(cvs.router, prefix=API_PREFIX)
app.include_router(applications.router, prefix=API_PREFIX)
