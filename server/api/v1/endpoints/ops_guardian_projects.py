import re
import time

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import require_groups
from core.database import get_db
from models.ops_guardian_project import OpsGuardianProject
from models.ops_guardian_project_log import OpsGuardianProjectLog
from models.user import User
from schemas.ops_guardian_project import (
    OpsGuardianProjectCreate,
    OpsGuardianProjectOut,
    OpsGuardianProjectLogsUpdate,
    OpsGuardianProjectUpdate,
    OpsGuardianProjectUrlStatus,
)

router = APIRouter()

URL_REGEX = re.compile(r"^(https?://)?([\w-]+(\.[\w-]+)+/?\.?\*?)$")


def _validate_name_and_url(name: str, url: str) -> tuple[str, str]:
    name = name.strip()
    url = url.strip()
    if not name or not url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Name and url are required")
    if not URL_REGEX.match(url):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid url format")
    return name, url


def _assert_no_duplicate(
    db: Session, user_id: int, name: str, url: str, exclude_id: int | None = None
) -> None:
    query = db.query(OpsGuardianProject).filter(
        OpsGuardianProject.user_id == user_id,
        (OpsGuardianProject.name == name) | (OpsGuardianProject.url == url),
    )
    if exclude_id is not None:
        query = query.filter(OpsGuardianProject.id != exclude_id)
    existing = query.first()
    if existing:
        field = "name" if existing.name == name else "URL"
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"A project with the same {field} already exists",
        )


def _get_project_for_user(db: Session, user_id: int, project_id: int) -> OpsGuardianProject:
    row = (
        db.query(OpsGuardianProject)
        .filter(OpsGuardianProject.id == project_id, OpsGuardianProject.user_id == user_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    return row


@router.get("/", response_model=list[OpsGuardianProjectOut])
async def list_ops_guardian_projects(
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(OpsGuardianProject)
        .filter(OpsGuardianProject.user_id == current_user.id)
        .order_by(func.lower(OpsGuardianProject.name))
        .all()
    )
    return rows


@router.post("/", response_model=OpsGuardianProjectOut)
async def create_ops_guardian_project(
    body: OpsGuardianProjectCreate,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    name, url = _validate_name_and_url(body.name, body.url)
    _assert_no_duplicate(db, current_user.id, name, url)

    row = OpsGuardianProject(user_id=current_user.id, name=name, url=url, is_live=body.is_live)
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


@router.put("/{project_id}", response_model=OpsGuardianProjectOut)
async def update_ops_guardian_project(
    project_id: int,
    body: OpsGuardianProjectUpdate,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    row = _get_project_for_user(db, current_user.id, project_id)
    name, url = _validate_name_and_url(body.name, body.url)
    _assert_no_duplicate(db, current_user.id, name, url, exclude_id=row.id)

    row.name = name
    row.url = url
    row.is_live = body.is_live
    db.commit()
    db.refresh(row)
    return row


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_ops_guardian_project(
    project_id: int,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    row = _get_project_for_user(db, current_user.id, project_id)
    db.delete(row)
    db.commit()


@router.put("/{project_id}/logs", response_model=OpsGuardianProjectOut)
async def update_ops_guardian_project_logs(
    project_id: int,
    body: OpsGuardianProjectLogsUpdate,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    row = _get_project_for_user(db, current_user.id, project_id)

    for entry in row.logs:
        db.delete(entry)
    db.flush()

    for log in body.logs:
        db.add(
            OpsGuardianProjectLog(
                project_id=row.id,
                log_name=log.log_name.strip(),
                log_location=log.log_location.strip(),
                enabled=log.enabled,
            )
        )

    db.commit()
    db.refresh(row)
    return row


@router.get("/check-url", response_model=OpsGuardianProjectUrlStatus)
async def check_ops_guardian_project_url(
    url: str = Query(...),
    _: User = Depends(require_groups("admin")),
):
    start = time.monotonic()
    try:
        response = httpx.get(url, timeout=10.0, follow_redirects=True)
        elapsed_ms = round((time.monotonic() - start) * 1000)
        return OpsGuardianProjectUrlStatus(
            status="Online" if response.is_success else "Offline",
            response_time_ms=elapsed_ms if response.is_success else None,
        )
    except httpx.HTTPError:
        return OpsGuardianProjectUrlStatus(status="Offline")
