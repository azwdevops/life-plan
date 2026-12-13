import json
import re
from typing import Optional

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload
from google.oauth2 import service_account

from core.config import settings

DRIVE_REQUEST_KWARGS = {"supportsAllDrives": True}


def normalize_drive_folder_id(folder_id: str) -> str:
    if not folder_id or not folder_id.strip():
        raise ValueError("google_drive_folder_id is required")

    cleaned = folder_id.strip()

    folders_match = re.search(r"/folders/([a-zA-Z0-9_-]+)", cleaned)
    if folders_match:
        cleaned = folders_match.group(1)

    id_match = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", cleaned)
    if id_match:
        cleaned = id_match.group(1)

    return re.sub(r"[^a-zA-Z0-9_-]", "", cleaned)


def _require_service_account_file() -> str:
    if not settings.GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE:
        raise ValueError(
            "LIFE_PLAN_GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE is not set - configure a Google service account "
            "credentials file to use Backup Management."
        )
    return settings.GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE


def authenticate():
    service_account_file = _require_service_account_file()
    creds = service_account.Credentials.from_service_account_file(service_account_file, scopes=[settings.GOOGLE_DRIVE_SCOPE])
    return creds


def get_service_account_email() -> str:
    service_account_file = _require_service_account_file()
    with open(service_account_file, "r", encoding="utf-8") as service_account_handle:
        service_account_data = json.load(service_account_handle)
    return service_account_data["client_email"]


def get_drive_service():
    return build("drive", "v3", credentials=authenticate())


def prepare_drive_folder(service, folder_id: str) -> str:
    return normalize_drive_folder_id(folder_id)


def create_file_in_drive_folder(
    service,
    local_path: str,
    file_name: str,
    parent_folder_id: str,
    mime_type: Optional[str] = None,
) -> str:
    file_metadata = {"name": file_name, "parents": [parent_folder_id]}
    media = MediaFileUpload(local_path, mimetype=mime_type, resumable=True)

    try:
        created = (
            service.files()
            .create(body=file_metadata, media_body=media, fields="id", **DRIVE_REQUEST_KWARGS)
            .execute()
        )
        return created["id"]
    except HttpError as error:
        if error.resp.status == 404:
            raise Exception(
                f"Google Drive folder not accessible: {parent_folder_id}. "
                f"Share this folder with {get_service_account_email()} as Editor."
            ) from error
        raise


def update_file_on_drive(service, drive_file_id: str, local_path: str, mime_type: Optional[str] = None):
    media = MediaFileUpload(local_path, mimetype=mime_type, resumable=True)
    service.files().update(fileId=drive_file_id, media_body=media, **DRIVE_REQUEST_KWARGS).execute()


def delete_old_backups_except_latest_n(service, parent_folder_id: str, retention_count: int):
    results = (
        service.files()
        .list(
            q=f"'{parent_folder_id}' in parents and trashed=false",
            fields="files(id, name, createdTime)",
            orderBy="createdTime",
            includeItemsFromAllDrives=True,
            **DRIVE_REQUEST_KWARGS,
        )
        .execute()
    )
    files = results.get("files", [])
    if len(files) > retention_count:
        files_to_delete = files[:-retention_count]
        for file in files_to_delete:
            service.files().delete(fileId=file["id"], **DRIVE_REQUEST_KWARGS).execute()
