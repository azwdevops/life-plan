from datetime import datetime, timedelta, timezone
from typing import Union

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import require_groups
from core.database import get_db
from core.utils_db_backup import test_backup_connection
from models.ops_guardian_backup import OpsGuardianDatabaseBackup, OpsGuardianFileBackup
from models.user import User
from schemas.ops_guardian_backup import (
    OpsGuardianDatabaseBackupCreate,
    OpsGuardianDatabaseBackupOut,
    OpsGuardianDatabaseBackupUpdate,
    OpsGuardianFileBackupCreate,
    OpsGuardianFileBackupOut,
    OpsGuardianFileBackupUpdate,
)
from tasks_backup import run_database_backup_task, run_file_backup_task

router = APIRouter()

# If a backup is still marked "running" after this long, assume the worker that was
# running it crashed/was restarted without ever reaching the task's finally block, and
# self-heal instead of leaving it stuck blocking future triggers forever.
STALE_RUNNING_AFTER = timedelta(hours=2)


def _reclaim_if_stale(backup: Union[OpsGuardianDatabaseBackup, OpsGuardianFileBackup], db: Session) -> None:
    if not backup.is_running:
        return
    if backup.running_since and datetime.now(timezone.utc) - backup.running_since < STALE_RUNNING_AFTER:
        return

    backup.is_running = False
    backup.running_since = None
    backup.last_run_status = "failed"
    backup.last_run_error = "Backup did not report completion in time (worker likely crashed or restarted)."
    db.commit()


@router.get("/database-backups", response_model=list[OpsGuardianDatabaseBackupOut])
def get_database_backups(db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))):
    return db.query(OpsGuardianDatabaseBackup).order_by(OpsGuardianDatabaseBackup.name).all()


@router.post("/database-backups", response_model=OpsGuardianDatabaseBackupOut)
def create_database_backup(
    payload: OpsGuardianDatabaseBackupCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_groups("admin")),
):
    existing = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A backup configuration with this name already exists")

    db_backup = OpsGuardianDatabaseBackup(**payload.model_dump())
    db.add(db_backup)
    db.commit()
    db.refresh(db_backup)
    return db_backup


@router.put("/database-backups/{backup_id}", response_model=OpsGuardianDatabaseBackupOut)
def update_database_backup(
    backup_id: int,
    payload: OpsGuardianDatabaseBackupUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_groups("admin")),
):
    db_backup = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.id == backup_id).first()
    if not db_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Database backup configuration not found")

    if payload.name != db_backup.name:
        existing = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.name == payload.name).first()
        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A backup configuration with this name already exists")

    for field, value in payload.model_dump().items():
        setattr(db_backup, field, value)

    db.commit()
    db.refresh(db_backup)
    return db_backup


@router.delete("/database-backups/{backup_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_database_backup(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    db_backup = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.id == backup_id).first()
    if not db_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Database backup configuration not found")

    db.delete(db_backup)
    db.commit()


@router.post("/database-backups/{backup_id}/test-connection")
def test_database_connection(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    db_backup = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.id == backup_id).first()
    if not db_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Database backup configuration not found")

    try:
        test_backup_connection(db_backup)
        return {"message": "Database connection successful"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Database connection failed: {str(e)}")


@router.post("/database-backups/{backup_id}/trigger-backup", status_code=status.HTTP_202_ACCEPTED)
def trigger_database_backup(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    db_backup = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.id == backup_id).first()
    if not db_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Database backup configuration not found")

    if not db_backup.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Backup configuration is not active")

    _reclaim_if_stale(db_backup, db)
    if db_backup.is_running:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Backup is already running for this configuration")

    db_backup.is_running = True
    db_backup.running_since = datetime.now(timezone.utc)
    db.commit()
    run_database_backup_task.delay(backup_id)
    return {"message": "Backup started in background", "backup_id": backup_id}


@router.get("/database-backups/{backup_id}/backup-status")
def get_database_backup_status(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    db_backup = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.id == backup_id).first()
    if not db_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Database backup configuration not found")

    _reclaim_if_stale(db_backup, db)
    return {
        "running": db_backup.is_running,
        "last_run_status": db_backup.last_run_status,
        "last_run_error": db_backup.last_run_error,
    }


@router.get("/file-backups", response_model=list[OpsGuardianFileBackupOut])
def get_file_backups(db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))):
    return db.query(OpsGuardianFileBackup).order_by(OpsGuardianFileBackup.name).all()


@router.post("/file-backups", response_model=OpsGuardianFileBackupOut)
def create_file_backup(
    payload: OpsGuardianFileBackupCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_groups("admin")),
):
    existing = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.name == payload.name).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A file backup configuration with this name already exists")

    file_backup = OpsGuardianFileBackup(**payload.model_dump())
    db.add(file_backup)
    db.commit()
    db.refresh(file_backup)
    return file_backup


@router.put("/file-backups/{backup_id}", response_model=OpsGuardianFileBackupOut)
def update_file_backup(
    backup_id: int,
    payload: OpsGuardianFileBackupUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_groups("admin")),
):
    file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
    if not file_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File backup configuration not found")

    if payload.name != file_backup.name:
        existing = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.name == payload.name).first()
        if existing:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="A file backup configuration with this name already exists")

    for field, value in payload.model_dump().items():
        setattr(file_backup, field, value)

    db.commit()
    db.refresh(file_backup)
    return file_backup


@router.delete("/file-backups/{backup_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_file_backup(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
    if not file_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File backup configuration not found")

    db.delete(file_backup)
    db.commit()


@router.post("/file-backups/{backup_id}/test-path")
def test_file_backup_path(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
    if not file_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File backup configuration not found")

    try:
        from core.utils_file_backup import test_file_source_path

        test_file_source_path(file_backup.source_path)
        return {"message": "Source path is accessible"}
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Source path check failed: {str(e)}")


@router.post("/file-backups/{backup_id}/test-drive")
def test_file_backup_drive(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
    if not file_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File backup configuration not found")

    try:
        from core.utils_file_backup import test_drive_folder_upload

        return test_drive_folder_upload(file_backup.google_drive_folder_id)
    except Exception as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/file-backups/{backup_id}/trigger-backup", status_code=status.HTTP_202_ACCEPTED)
def trigger_file_backup(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
    if not file_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File backup configuration not found")

    if not file_backup.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File backup configuration is not active")

    _reclaim_if_stale(file_backup, db)
    if file_backup.is_running:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="File backup is already running for this configuration")

    file_backup.is_running = True
    file_backup.running_since = datetime.now(timezone.utc)
    db.commit()
    run_file_backup_task.delay(backup_id)
    return {"message": "File backup started in background", "backup_id": backup_id}


@router.get("/file-backups/{backup_id}/backup-status")
def get_file_backup_status(
    backup_id: int, db: Session = Depends(get_db), current_user: User = Depends(require_groups("admin"))
):
    file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
    if not file_backup:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File backup configuration not found")

    _reclaim_if_stale(file_backup, db)
    return {
        "running": file_backup.is_running,
        "last_run_status": file_backup.last_run_status,
        "last_run_error": file_backup.last_run_error,
    }
