import os
import subprocess

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import require_groups
from core.database import get_db
from models.ops_guardian_project import OpsGuardianProject
from models.ops_guardian_project_log import OpsGuardianProjectLog
from models.user import User
from schemas.ops_guardian_log import OpsGuardianLogClearIn, OpsGuardianLogClearOut, OpsGuardianLogReadOut

router = APIRouter()


def _get_log_for_user(db: Session, user_id: int, project_id: int, log_name: str) -> OpsGuardianProjectLog:
    project = (
        db.query(OpsGuardianProject)
        .filter(OpsGuardianProject.id == project_id, OpsGuardianProject.user_id == user_id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    log = next((entry for entry in project.logs if entry.log_name == log_name), None)
    if not log:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Log '{log_name}' not found for this project",
        )
    return log


def _is_sudo_auth_failure(output: str) -> bool:
    lowered = output.lower()
    return any(
        phrase in lowered
        for phrase in (
            "sorry, try again",
            "incorrect password",
            "no password was provided",
            "authentication failure",
            "incorrect password attempts",
        )
    )


@router.get("/read", response_model=OpsGuardianLogReadOut)
async def read_ops_guardian_log_file(
    project_id: int = Query(...),
    log_name: str = Query(...),
    lines: int = Query(30, ge=1, le=1000),
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    log = _get_log_for_user(db, current_user.id, project_id, log_name)

    if not os.path.isfile(log.log_location):
        return OpsGuardianLogReadOut(lines=[], total_lines=0)

    with open(log.log_location, "r", errors="replace") as f:
        all_lines = [line.rstrip("\n") for line in f if line.strip()]

    return OpsGuardianLogReadOut(lines=all_lines[-lines:], total_lines=len(all_lines))


@router.post("/clear", response_model=OpsGuardianLogClearOut)
async def clear_ops_guardian_log_file(
    body: OpsGuardianLogClearIn,
    current_user: User = Depends(require_groups("admin")),
    db: Session = Depends(get_db),
):
    log = _get_log_for_user(db, current_user.id, body.project_id, body.log_name)

    if not os.path.isfile(log.log_location):
        return OpsGuardianLogClearOut(message=f"Log file not found: {log.log_location}")

    result = subprocess.run(
        ["sudo", "-k", "-S", "cp", "/dev/null", log.log_location],
        input=f"{body.password}\n",
        capture_output=True,
        text=True,
    )
    output = (result.stdout + result.stderr).strip()

    if result.returncode != 0 or _is_sudo_auth_failure(output):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=output or "Incorrect sudo password",
        )

    return OpsGuardianLogClearOut(message=f"Log file '{log.log_name}' cleared successfully")
