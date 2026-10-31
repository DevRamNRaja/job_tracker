import uuid
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.core.dependencies import ApplicationServiceDep, CurrentUser
from app.models import ApplicationStatus
from app.schemas.application import (
    ApplicationCreate,
    ApplicationDetail,
    ApplicationPage,
    ApplicationRead,
    ApplicationSort,
    ApplicationSummary,
    ApplicationUpdate,
    SortOrder,
    StatusChange,
    StatusHistoryRead,
)

router = APIRouter(prefix="/applications", tags=["applications"])


@router.get("", response_model=ApplicationPage)
async def list_applications(
    user: CurrentUser,
    service: ApplicationServiceDep,
    # Named status_filter in Python so it doesn't hide fastapi's `status`.
    status_filter: Annotated[ApplicationStatus | None, Query(alias="status")] = None,
    search: Annotated[str | None, Query(max_length=200)] = None,
    sort: ApplicationSort = "created_on",
    order: SortOrder = "desc",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
):
    items, total = await service.list_applications(
        user.user_id,
        status=status_filter,
        search=search,
        sort=sort,
        order=order,
        limit=limit,
        offset=offset,
    )
    return ApplicationPage(
        items=[ApplicationSummary.model_validate(item) for item in items], total=total
    )


@router.post("", response_model=ApplicationRead, status_code=status.HTTP_201_CREATED)
async def create_application(
    body: ApplicationCreate, user: CurrentUser, service: ApplicationServiceDep
):
    return await service.create(user.user_id, body)


# Must be declared before /{job_id}. Otherwise "follow-ups" is parsed as a
# job_id and the request fails with 422.
@router.get("/follow-ups", response_model=list[ApplicationSummary])
async def list_follow_ups(
    on: Annotated[date, Query(description="The User's today, sent by the frontend")],
    user: CurrentUser,
    service: ApplicationServiceDep,
):
    return await service.follow_ups(user.user_id, on)


@router.get("/{job_id}", response_model=ApplicationDetail)
async def get_application(job_id: uuid.UUID, user: CurrentUser, service: ApplicationServiceDep):
    application, history = await service.get_with_history(user.user_id, job_id)
    return ApplicationDetail(
        **ApplicationRead.model_validate(application).model_dump(),
        history=[StatusHistoryRead.model_validate(entry) for entry in history],
    )


@router.patch("/{job_id}", response_model=ApplicationRead)
async def update_application(
    job_id: uuid.UUID,
    body: ApplicationUpdate,
    user: CurrentUser,
    service: ApplicationServiceDep,
):
    return await service.update(user.user_id, job_id, body)


@router.patch("/{job_id}/status", response_model=ApplicationRead)
async def change_status(
    job_id: uuid.UUID,
    body: StatusChange,
    user: CurrentUser,
    service: ApplicationServiceDep,
):
    return await service.change_status(user.user_id, job_id, body)


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_application(
    job_id: uuid.UUID, user: CurrentUser, service: ApplicationServiceDep
) -> None:
    await service.delete(user.user_id, job_id)
