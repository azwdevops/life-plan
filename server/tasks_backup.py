import logging
from datetime import datetime, timezone

from celery_app import app
from core.database import SessionLocal
from core.utils_db_backup import build_backup_config, upload_database_backup_file
from core.utils_file_backup import run_incremental_file_backup
from models.ops_guardian_backup import OpsGuardianDatabaseBackup, OpsGuardianFileBackup

logger = logging.getLogger("celery.life_plan")

RETENTION_COUNT = 30


@app.task(name="life_plan.run_database_backup")
def run_database_backup_task(backup_id: int) -> None:
    db = SessionLocal()
    try:
        db_backup = db.query(OpsGuardianDatabaseBackup).filter(OpsGuardianDatabaseBackup.id == backup_id).first()
        if not db_backup:
            return

        try:
            backup_config = build_backup_config(db_backup)
            upload_database_backup_file(backup_config=backup_config, retention_count=RETENTION_COUNT)
        except Exception as error:
            logger.exception("Database backup failed for backup_id=%s", backup_id)
            db_backup.last_run_status = "failed"
            db_backup.last_run_error = str(error)
        else:
            db_backup.latest_backup_datetime = datetime.now(timezone.utc)
            db_backup.last_run_status = "success"
            db_backup.last_run_error = None
        finally:
            db_backup.is_running = False
            db_backup.running_since = None
            db.commit()
    finally:
        db.close()


@app.task(name="life_plan.run_file_backup")
def run_file_backup_task(backup_id: int) -> None:
    db = SessionLocal()
    try:
        file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
        if not file_backup:
            return

        try:
            run_incremental_file_backup(file_backup, db)
        except Exception as error:
            logger.exception("File backup failed for backup_id=%s", backup_id)
            db.rollback()
            file_backup = db.query(OpsGuardianFileBackup).filter(OpsGuardianFileBackup.id == backup_id).first()
            if file_backup:
                file_backup.last_run_status = "failed"
                file_backup.last_run_error = str(error)
        else:
            file_backup.last_run_status = "success"
            file_backup.last_run_error = None
        finally:
            if file_backup:
                file_backup.is_running = False
                file_backup.running_since = None
            db.commit()
    finally:
        db.close()
