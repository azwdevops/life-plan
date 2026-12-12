import os
import platform
import socket
import subprocess
import sys
import time

from fastapi import APIRouter, Depends, HTTPException, Query, status

from api.v1.endpoints.auth import require_groups
from models.user import User
from schemas.system_monitor import (
    DetailedDiskEntryOut,
    DiskSpaceOut,
    MemoryUsageOut,
    MetricPointOut,
    MetricsHistoryOut,
    SystemInfoOut,
)
from utils.sar_metrics import get_system_metrics_history, parse_range_params

router = APIRouter()

_PROCESS_START = time.monotonic()


def _format_uptime(seconds: float) -> str:
    seconds = int(seconds)
    days, seconds = divmod(seconds, 86400)
    hours, seconds = divmod(seconds, 3600)
    minutes, _ = divmod(seconds, 60)
    if days > 0:
        return f"{days}d {hours}h {minutes}m"
    if hours > 0:
        return f"{hours}h {minutes}m"
    return f"{minutes}m"


def _format_bytes(num_bytes: float) -> str:
    if num_bytes == 0:
        return "0 Bytes"
    units = ["Bytes", "KB", "MB", "GB", "TB"]
    size = float(num_bytes)
    unit_index = 0
    while size >= 1024 and unit_index < len(units) - 1:
        size /= 1024
        unit_index += 1
    return f"{round(size, 2)} {units[unit_index]}"


def _run_df(args: list[str]) -> list[str]:
    try:
        result = subprocess.run(["df", *args], capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.SubprocessError) as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to run df") from exc
    lines = result.stdout.strip().split("\n")
    return lines[1:] if len(lines) > 1 else []


@router.get("/disk-space", response_model=DiskSpaceOut)
async def get_disk_space(_: User = Depends(require_groups("admin"))):
    lines = _run_df(["-h", "/"])
    if not lines:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to parse disk space information")

    parts = lines[0].split()
    if len(parts) < 5:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Failed to parse disk space information")

    used_percentage = float(parts[4].rstrip("%"))
    return DiskSpaceOut(
        total_size=parts[1],
        used_space=parts[2],
        free_space=parts[3],
        used_percentage=used_percentage,
        free_percentage=round(100 - used_percentage, 2),
        mount_point="/",
        filesystem=parts[0],
    )


@router.get("/disk-space/detailed", response_model=list[DetailedDiskEntryOut])
async def get_detailed_disk_info(_: User = Depends(require_groups("admin"))):
    entries = []
    for line in _run_df(["-h"]):
        parts = line.split()
        if len(parts) < 6:
            continue
        used_percentage = float(parts[4].rstrip("%"))
        entries.append(
            DetailedDiskEntryOut(
                filesystem=parts[0],
                total_size=parts[1],
                used_space=parts[2],
                available_space=parts[3],
                used_percentage=used_percentage,
                free_percentage=round(100 - used_percentage, 2),
                mount_point=parts[5],
            )
        )
    return entries


def _read_meminfo() -> MemoryUsageOut:
    values: dict[str, int] = {}
    with open("/proc/meminfo") as f:
        for line in f:
            key, _, rest = line.partition(":")
            rest = rest.strip()
            if rest.endswith("kB"):
                values[key] = int(rest[:-2].strip()) * 1024

    total = values.get("MemTotal", 0)
    available = values.get("MemAvailable", values.get("MemFree", 0))
    used = max(total - available, 0)
    used_percentage = round((used / total) * 100) if total else 0
    return MemoryUsageOut(
        total=_format_bytes(total),
        used=_format_bytes(used),
        free=_format_bytes(available),
        used_percentage=used_percentage,
        free_percentage=100 - used_percentage,
    )


@router.get("/system-info", response_model=SystemInfoOut)
async def get_system_info(_: User = Depends(require_groups("admin"))):
    try:
        with open("/proc/uptime") as f:
            uptime_seconds = float(f.read().split()[0])
    except OSError:
        uptime_seconds = 0.0

    process_uptime_seconds = time.monotonic() - _PROCESS_START

    return SystemInfoOut(
        platform=platform.system().lower(),
        arch=platform.machine(),
        hostname=socket.gethostname(),
        uptime_seconds=uptime_seconds,
        uptime_formatted=_format_uptime(uptime_seconds),
        cpu_count=os.cpu_count() or 1,
        load_average=list(os.getloadavg()),
        python_version=sys.version.split()[0],
        process_uptime_seconds=process_uptime_seconds,
        process_uptime_formatted=_format_uptime(process_uptime_seconds),
        memory=_read_meminfo(),
    )


@router.get("/metrics-history", response_model=MetricsHistoryOut)
async def get_metrics_history(
    range: str | None = Query(None),
    from_: str | None = Query(None, alias="from"),
    to: str | None = Query(None),
    _: User = Depends(require_groups("admin")),
):
    from_dt, to_dt = parse_range_params(range, from_, to)
    points, files_read = get_system_metrics_history(from_dt, to_dt)

    message = None
    if files_read == 0:
        message = "No sysstat data found for this range. Is sysstat installed and running (sadc)?"

    return MetricsHistoryOut(points=[MetricPointOut(**p) for p in points], message=message)
