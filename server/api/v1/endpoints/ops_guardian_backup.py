import logging
import threading
from datetime import datetime
from typing import Any, Dict
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from api.v1.endpoints.auth import require_groups
from core.config import settings
from core.database import SessionLocal, get_db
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

router = APIRouter()
logger = logging.getLogger("uvicorn.error")

RETENTION_COUNT = 30
_active_db_backups: set[int] = set()
_active_file_backups: set[int] = set()


def _start_daemon_thread(target, *args) -> None:
    thread = threading.Thread(target=target, args=args, daemon=True)
    thread.start()


def _postgres_credentials_from_database_url() -> Dict[str, str]:
    parsed = urlsplit(settings.DATABASE_URL)
    if not parsed.hostname or not parsed.username:
        raise ValueError("DATABASE_URL is not a valid postgresql connection string")
    return {
        "db_host": parsed.hostname,
        "db_user": parsed.username,
        "db_password": parsed.password or "",
    }


def build_backup_config(db_backup: OpsGuardianDatabaseBackup) -> Dict[str, Any]:
    if db_backup.db_type == "postgresql":
        credentials = _postgres_credentials_from_database_url()
    elif db_backup.db_type == "mongodb":
        if not settings.MONGO_HOST:
            raise ValueError("LIFE_PLAN_MONGO_HOST is not configured")
        credentials = {
            "db_host": settings.MONGO_HOST,
            "db_user": settings.MONGO_USER,
            "db_password": settings.MONGO_PASSWORD,
        }
    else:
        raise ValueError(f"Unsupported database type: {db_backup.db_type}")

    return {
        **credentials,
        "db_name": db_backup.db_name,
        "db_type": db_backup.db_type,
        "backup_path": db_backup.backup_path,
        "google_drive_folder_id": db_backup.google_drive_folder_id,
    }


def test_backup_connection(db_backup: OpsGuardianDatabaseBackup) -> None:
    config = build_backup_config(db_backup)

    if db_backup.db_type == "postgresql":
        import psycopg2

        conn = psycopg2.connect(
            host=config["db_host"], user=config["db_user"], password=config["db_password"], database=db_backup.db_name
        )
        conn.close()
        return

    if db_backup.db_type == "mongodb":
        from pymongo import MongoClient

        client = MongoClient(host=config["db_host"], port=27017)
        client[db_backup.db_name].list_collection_names()
        client.close()
        return

    raise ValueError(f"Unsupported database type: {db_backup.db_type}")


def _run_db_backup_task(backup_id: int) -> None:
    db = SessionLocal()
    try:
        db_backup = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.id == backup_id).first()
        if not db_backup:
            return

        from core.utils_db_backup import upload_database_backup_file

        backup_config = build_backup_config(db_backup)
        upload_database_backup_file(backup_config=backup_config, retention_count=RETENTION_COUNT)
        db_backup.latest_backup_datetime = datetime.utcnow()
        db.commit()
    except Exception:
        logger.exception("Database backup failed for backup_id=%s", backup_id)
        db.rollback()
    finally:
        _active_db_backups.discard(backup_id)
        db.close()


def _run_file_backup_task(backup_id: int) -> None:
    db = SessionLocal()
    try:
        file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
        if not file_backup:
            return

        from core.utils_file_backup import run_incremental_file_backup

        run_incremental_file_backup(file_backup, db)
    except Exception:
        logger.exception("File backup failed for backup_id=%s", backup_id)
        db.rollback()
    finally:
        _active_file_backups.discard(backup_id)
        db.close()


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

    if backup_id in _active_db_backups:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Backup is already running for this configuration")

    _active_db_backups.add(backup_id)
    _start_daemon_thread(_run_db_backup_task, backup_id)
    return {"message": "Backup started in background", "backup_id": backup_id}


@router.get("/database-backups/{backup_id}/backup-status")
def get_database_backup_status(backup_id: int, current_user: User = Depends(require_groups("admin"))):
    return {"running": backup_id in _active_db_backups}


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

    if backup_id in _active_file_backups:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="File backup is already running for this configuration")

    _active_file_backups.add(backup_id)
    _start_daemon_thread(_run_file_backup_task, backup_id)
    return {"message": "File backup started in background", "backup_id": backup_id}


@router.get("/file-backups/{backup_id}/backup-status")
def get_file_backup_status(backup_id: int, current_user: User = Depends(require_groups("admin"))):
    return {"running": backup_id in _active_file_backups}
