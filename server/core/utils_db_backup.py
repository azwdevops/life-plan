import os
import shutil
import subprocess
import time
from typing import Any, Dict
from urllib.parse import urlsplit

from core.config import settings
from core.google_drive import (
    create_file_in_drive_folder,
    delete_old_backups_except_latest_n,
    get_drive_service,
    prepare_drive_folder,
)
from models.ops_guardian_backup import OpsGuardianDatabaseBackup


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


def _verify_backup_file(backup_file_path: str) -> None:
    if not os.path.exists(backup_file_path):
        raise Exception(f"Backup file was not created: {backup_file_path}")

    if os.path.getsize(backup_file_path) == 0:
        raise Exception(f"Backup file is empty: {backup_file_path}")


def _run(args: list[str], env: Dict[str, str] | None = None, timeout: int = 3600) -> subprocess.CompletedProcess:
    return subprocess.run(args, capture_output=True, text=True, env=env, timeout=timeout)


def create_db_backup(backup_config: Dict[str, Any]) -> Dict[str, str]:
    """Create a local database dump. backup_config requires db_host, db_user, db_password,
    db_name, backup_path, db_type."""
    db_host = backup_config["db_host"]
    db_user = backup_config["db_user"]
    db_password = backup_config["db_password"]
    db_name = backup_config["db_name"]
    backup_path = backup_config["backup_path"]
    db_type = backup_config.get("db_type", "postgresql").lower()

    os.makedirs(backup_path, exist_ok=True)
    timestamp = time.strftime("%Y-%m-%d-%H-%M-%S")

    if db_type == "postgresql":
        backup_file = f"{db_name}_{timestamp}.sql"
        backup_file_path = os.path.join(backup_path, backup_file)

        with open(backup_file_path, "w", encoding="utf-8") as dump_handle:
            result = _run(
                ["pg_dump", "-h", db_host, "-U", db_user, "-d", db_name],
                env={**os.environ, "PGPASSWORD": db_password},
            )
            dump_handle.write(result.stdout)

        if result.returncode != 0:
            raise Exception(result.stderr.strip() or f"pg_dump failed with exit code {result.returncode}")

        _verify_backup_file(backup_file_path)
        return {"BACKUP_PATH": backup_path, "BACKUP_FILE": backup_file}

    if db_type == "mongodb":
        backup_file = f"{db_name}_{timestamp}.tar.gz"
        dump_dir = os.path.join(backup_path, "dump")

        if os.path.exists(dump_dir):
            shutil.rmtree(dump_dir)

        dump_args = ["mongodump", "--host", db_host, "--port", "27017", "--db", db_name, "--out", backup_path]
        if db_user and db_password:
            dump_args[1:1] = ["--username", db_user, "--password", db_password]

        result = _run(dump_args)
        if result.returncode != 0:
            raise Exception(result.stderr.strip() or f"mongodump failed with exit code {result.returncode}")

        if not os.path.exists(dump_dir):
            db_dir = os.path.join(backup_path, db_name)
            if os.path.exists(db_dir):
                shutil.move(db_dir, dump_dir)
            else:
                raise Exception("mongodump did not create the dump directory. Check DB credentials/host.")

        backup_file_path = os.path.join(backup_path, backup_file)
        result = subprocess.run(
            ["tar", "-czf", backup_file, "dump"], cwd=backup_path, capture_output=True, text=True, timeout=3600
        )
        if result.returncode != 0:
            raise Exception(result.stderr.strip() or f"tar failed with exit code {result.returncode}")

        shutil.rmtree(dump_dir, ignore_errors=True)
        _verify_backup_file(backup_file_path)
        return {"BACKUP_PATH": backup_path, "BACKUP_FILE": backup_file}

    raise ValueError(f"Unsupported database type: {db_type}")


def upload_database_backup_file(backup_config: Dict[str, Any], retention_count: int) -> Dict[str, str]:
    backup_files = create_db_backup(backup_config)

    parent_folder_id = backup_config.get("google_drive_folder_id")
    if not parent_folder_id:
        raise ValueError("google_drive_folder_id is required in backup_config")

    file_path = os.path.join(backup_files["BACKUP_PATH"], backup_files["BACKUP_FILE"])
    if not os.path.exists(file_path):
        raise Exception(f"Backup file not found for upload: {file_path}")

    try:
        service = get_drive_service()
        drive_folder_id = prepare_drive_folder(service, parent_folder_id)

        delete_old_backups_except_latest_n(service, drive_folder_id, retention_count)

        mime_type = "application/gzip" if backup_config.get("db_type") == "mongodb" else None
        create_file_in_drive_folder(service, file_path, backup_files["BACKUP_FILE"], drive_folder_id, mime_type=mime_type)

        return {"message": "Backup created and uploaded successfully", "file": backup_files["BACKUP_FILE"]}
    finally:
        if os.path.exists(file_path):
            os.remove(file_path)
