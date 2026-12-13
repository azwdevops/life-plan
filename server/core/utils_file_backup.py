import hashlib
import os
import tempfile
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from core.google_drive import (
    create_file_in_drive_folder,
    get_drive_service,
    get_service_account_email,
    prepare_drive_folder,
    update_file_on_drive,
)
from models.ops_guardian_backup import OpsGuardianFileBackup, OpsGuardianFileBackupState

DRIVE_SPACE_REPLACEMENT = "—"


def encode_drive_path_name(name: str) -> str:
    return name.replace(" ", DRIVE_SPACE_REPLACEMENT)


def encode_drive_backup_filename(relative_path: str) -> str:
    normalized = _normalize_relative_path(relative_path)
    parts = normalized.split("/")
    return DRIVE_SPACE_REPLACEMENT.join(encode_drive_path_name(part) for part in parts)


@dataclass
class ScannedFile:
    relative_path: str
    absolute_path: str
    content_hash: str
    file_size: int
    modified_at: datetime


def _hash_file(path: str) -> str:
    digest = hashlib.md5()
    with open(path, "rb") as file_handle:
        for chunk in iter(lambda: file_handle.read(8192), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _normalize_relative_path(path: str) -> str:
    return path.replace("\\", "/")


def _metadata_matches(existing_state: OpsGuardianFileBackupState, file_size: int, mtime_timestamp: float) -> bool:
    if existing_state.file_size != file_size:
        return False
    existing_mtime = existing_state.modified_at
    if existing_mtime.tzinfo is None:
        existing_mtime = existing_mtime.replace(tzinfo=timezone.utc)
    return abs(existing_mtime.timestamp() - mtime_timestamp) < 1


def _scan_source(
    source_path: str, existing_states: Optional[Dict[str, OpsGuardianFileBackupState]] = None
) -> List[ScannedFile]:
    existing_states = existing_states or {}
    if not os.path.exists(source_path):
        raise Exception(f"Source path not found: {source_path}")

    scanned_files: List[ScannedFile] = []

    if os.path.isfile(source_path):
        stat = os.stat(source_path)
        relative_path = os.path.basename(source_path)
        existing_state = existing_states.get(relative_path)
        if existing_state and _metadata_matches(existing_state, stat.st_size, stat.st_mtime):
            content_hash = existing_state.content_hash
        else:
            content_hash = _hash_file(source_path)
        scanned_files.append(
            ScannedFile(
                relative_path=relative_path,
                absolute_path=source_path,
                content_hash=content_hash,
                file_size=stat.st_size,
                modified_at=datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc),
            )
        )
        return scanned_files

    if not os.path.isdir(source_path):
        raise Exception(f"Source path is not a file or directory: {source_path}")

    root_path = os.path.abspath(source_path)
    for current_root, _, filenames in os.walk(root_path):
        for filename in filenames:
            absolute_path = os.path.join(current_root, filename)
            relative_path = _normalize_relative_path(os.path.relpath(absolute_path, root_path))
            stat = os.stat(absolute_path)
            existing_state = existing_states.get(relative_path)
            if existing_state and _metadata_matches(existing_state, stat.st_size, stat.st_mtime):
                content_hash = existing_state.content_hash
            else:
                content_hash = _hash_file(absolute_path)
            scanned_files.append(
                ScannedFile(
                    relative_path=relative_path,
                    absolute_path=absolute_path,
                    content_hash=content_hash,
                    file_size=stat.st_size,
                    modified_at=datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc),
                )
            )

    return scanned_files


def run_incremental_file_backup(file_backup: OpsGuardianFileBackup, db: Session) -> dict:
    existing_states: Dict[str, OpsGuardianFileBackupState] = {
        state.relative_path: state
        for state in db.query(OpsGuardianFileBackupState)
        .filter(OpsGuardianFileBackupState.file_backup_id == file_backup.id)
        .all()
    }

    scanned_files = _scan_source(file_backup.source_path, existing_states)

    service = get_drive_service()
    drive_folder_id = prepare_drive_folder(service, file_backup.google_drive_folder_id)

    uploaded_count = 0
    updated_count = 0
    skipped_count = 0

    for scanned_file in scanned_files:
        existing_state = existing_states.get(scanned_file.relative_path)
        if existing_state and existing_state.content_hash == scanned_file.content_hash:
            skipped_count += 1
            continue

        drive_file_name = encode_drive_backup_filename(scanned_file.relative_path)

        if existing_state:
            update_file_on_drive(service, existing_state.drive_file_id, scanned_file.absolute_path)
            existing_state.content_hash = scanned_file.content_hash
            existing_state.file_size = scanned_file.file_size
            existing_state.modified_at = scanned_file.modified_at
            updated_count += 1
        else:
            drive_file_id = create_file_in_drive_folder(
                service, scanned_file.absolute_path, drive_file_name, drive_folder_id
            )
            db.add(
                OpsGuardianFileBackupState(
                    file_backup_id=file_backup.id,
                    relative_path=scanned_file.relative_path,
                    content_hash=scanned_file.content_hash,
                    drive_file_id=drive_file_id,
                    file_size=scanned_file.file_size,
                    modified_at=scanned_file.modified_at,
                )
            )
            uploaded_count += 1

    file_backup.latest_backup_datetime = datetime.utcnow()
    db.commit()

    return {
        "message": "Incremental file backup completed",
        "total_files_scanned": len(scanned_files),
        "uploaded": uploaded_count,
        "updated": updated_count,
        "skipped": skipped_count,
    }


def test_drive_folder_upload(folder_id: str) -> dict:
    service = get_drive_service()
    drive_folder_id = prepare_drive_folder(service, folder_id)
    temp_path = None

    try:
        with tempfile.NamedTemporaryFile(mode="w", delete=False, suffix=".txt") as temp_file:
            temp_file.write("life-plan drive test")
            temp_path = temp_file.name

        drive_file_id = create_file_in_drive_folder(
            service,
            temp_path,
            f"life-plan-drive-test-{int(datetime.now(timezone.utc).timestamp())}.txt",
            drive_folder_id,
        )
        service.files().delete(fileId=drive_file_id, supportsAllDrives=True).execute()

        return {
            "message": "Google Drive folder upload test successful",
            "service_account_email": get_service_account_email(),
            "folder_id": drive_folder_id,
        }
    except Exception as error:
        raise Exception(
            f"Google Drive upload test failed for folder {drive_folder_id}. "
            f"Share this folder with {get_service_account_email()} as Editor. Details: {error}"
        )
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)


def test_file_source_path(source_path: str) -> None:
    if not os.path.exists(source_path):
        raise Exception(f"Source path not found: {source_path}")

    if not (os.path.isfile(source_path) or os.path.isdir(source_path)):
        raise Exception(f"Source path is not a file or directory: {source_path}")
