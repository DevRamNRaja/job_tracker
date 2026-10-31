from datetime import UTC, datetime

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from app.jobs.cleanup import delete_expired_tokens


def create_scheduler() -> AsyncIOScheduler:
    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        delete_expired_tokens,
        trigger="interval",
        hours=1,
        id="delete_expired_tokens",
        replace_existing=True,
        max_instances=1,  # never two runs of this job at the same time
        coalesce=True,  # after downtime, run once instead of catching up every missed hour
        # Also run right after startup: a hosted app that sleeps and restarts often
        # might otherwise never reach the first full hour.
        next_run_time=datetime.now(UTC),
    )
    return scheduler
