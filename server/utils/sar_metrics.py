import bz2
import gzip
import json
import lzma
import os
import subprocess
import tempfile
from datetime import datetime, timedelta, timezone

SYSSTAT_DIR = "/var/log/sysstat"
MAX_POINTS = 300

# sysstat names daily files `saDD` (day-of-month) by default, which collides across
# months once retention (HISTORY) exceeds ~28 days. Past that, sysstat's own `sa1`
# script automatically switches to `saYYYYMMDD` (sadc's `-D` option) - so both
# naming schemes can be present on disk: ISO-named files going forward, and any
# legacy `saDD` files left over from before HISTORY was raised.
DECOMPRESSORS = {".xz": lzma.open, ".gz": gzip.open, ".bz2": bz2.open}

RANGE_SECONDS = {
    "1h": 60 * 60,
    "6h": 6 * 60 * 60,
    "24h": 24 * 60 * 60,
    "7d": 7 * 24 * 60 * 60,
    "30d": 30 * 24 * 60 * 60,
    "180d": 180 * 24 * 60 * 60,
    "365d": 365 * 24 * 60 * 60,
}


def parse_range_params(range_param: str | None, from_param: str | None, to_param: str | None) -> tuple[datetime, datetime]:
    to_dt = datetime.now(timezone.utc)
    if to_param:
        try:
            to_dt = datetime.fromisoformat(to_param.replace("Z", "+00:00"))
        except ValueError:
            pass

    if from_param:
        try:
            from_dt = datetime.fromisoformat(from_param.replace("Z", "+00:00"))
            return from_dt, to_dt
        except ValueError:
            pass

    seconds = RANGE_SECONDS.get(range_param or "24h", RANGE_SECONDS["24h"])
    return to_dt - timedelta(seconds=seconds), to_dt


def _candidate_sa_paths(date: datetime) -> list[str]:
    day = f"{date.day:02d}"
    iso_day = f"{date.year}{date.month:02d}{date.day:02d}"

    # ISO-named (saYYYYMMDD) checked first since that's what new files use once
    # HISTORY > 28; legacy saDD is only a fallback for files predating that switch.
    bases = [f"{SYSSTAT_DIR}/sa{iso_day}", f"{SYSSTAT_DIR}/sa{day}"]
    return [base + ext for base in bases for ext in ["", *DECOMPRESSORS.keys()]]


def _resolve_sa_file_for_date(date: datetime) -> str | None:
    for path in _candidate_sa_paths(date):
        if os.path.isfile(path):
            return path
    return None


def _enumerate_sa_files(from_dt: datetime, to_dt: datetime) -> list[str]:
    paths: list[str] = []
    cursor = from_dt.date()
    last = to_dt.date()
    while cursor <= last:
        resolved = _resolve_sa_file_for_date(datetime(cursor.year, cursor.month, cursor.day))
        if resolved and resolved not in paths:
            paths.append(resolved)
        cursor += timedelta(days=1)
    return paths


def _decompress_to_temp_file(file_path: str) -> str:
    ext = next(e for e in DECOMPRESSORS if file_path.endswith(e))
    opener = DECOMPRESSORS[ext]
    fd, tmp_path = tempfile.mkstemp(prefix="sar-")
    with os.fdopen(fd, "wb") as out, opener(file_path, "rb") as src:
        out.write(src.read())
    return tmp_path


def _read_sadf_json(file_path: str) -> str:
    ext = next((e for e in DECOMPRESSORS if file_path.endswith(e)), None)
    # sadf needs a seekable real file - a compressed file is decompressed to a
    # real temp file first rather than piped in.
    target_path = file_path if ext is None else _decompress_to_temp_file(file_path)
    try:
        result = subprocess.run(
            ["sadf", "-j", "--", "-u", "-r", "-n", "DEV", target_path],
            capture_output=True,
            text=True,
            timeout=30,
        )
        return result.stdout
    finally:
        if ext is not None:
            try:
                os.unlink(target_path)
            except OSError:
                pass


def _read_day_statistics(file_path: str) -> list[dict]:
    try:
        stdout = _read_sadf_json(file_path)
        parsed = json.loads(stdout)
        return parsed.get("sysstat", {}).get("hosts", [{}])[0].get("statistics", [])
    except Exception:
        # Missing/corrupt/unreadable day file shouldn't fail the whole range
        return []


def _to_metric_point(stat: dict) -> dict | None:
    ts = stat.get("timestamp") or {}
    date_str, time_str = ts.get("date"), ts.get("time")
    if not date_str or not time_str:
        return None
    try:
        timestamp = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None

    cpu_loads = stat.get("cpu-load") or []
    cpu_all = next((c for c in cpu_loads if c.get("cpu") == "all"), None)
    net_devs = [n for n in (stat.get("network", {}).get("net-dev") or []) if n.get("iface") != "lo"]

    return {
        "timestamp": timestamp.isoformat() + "Z",
        "cpu_percent": round((100 - cpu_all["idle"]) * 100) / 100 if cpu_all else 0.0,
        "memory_used_percent": round((stat.get("memory", {}).get("memused-percent") or 0) * 100) / 100,
        "network_rx_kbps": round(sum(n.get("rxkB", 0) for n in net_devs) * 100) / 100,
        "network_tx_kbps": round(sum(n.get("txkB", 0) for n in net_devs) * 100) / 100,
    }


def _downsample(points: list[dict]) -> list[dict]:
    if len(points) <= MAX_POINTS:
        return points

    bucket_size = -(-len(points) // MAX_POINTS)  # ceil division
    buckets = []
    for i in range(0, len(points), bucket_size):
        bucket = points[i : i + bucket_size]
        buckets.append(
            {
                "timestamp": bucket[len(bucket) // 2]["timestamp"],
                "cpu_percent": round((sum(p["cpu_percent"] for p in bucket) / len(bucket)) * 100) / 100,
                "memory_used_percent": round((sum(p["memory_used_percent"] for p in bucket) / len(bucket)) * 100) / 100,
                "network_rx_kbps": round((sum(p["network_rx_kbps"] for p in bucket) / len(bucket)) * 100) / 100,
                "network_tx_kbps": round((sum(p["network_tx_kbps"] for p in bucket) / len(bucket)) * 100) / 100,
            }
        )
    return buckets


def get_system_metrics_history(from_dt: datetime, to_dt: datetime) -> tuple[list[dict], int]:
    file_paths = _enumerate_sa_files(from_dt, to_dt)
    all_points: list[dict] = []
    for path in file_paths:
        all_points.extend(_read_day_statistics(path))

    points = [p for p in (_to_metric_point(s) for s in all_points) if p is not None]

    from_ts, to_ts = from_dt.timestamp(), to_dt.timestamp()
    points = [p for p in points if from_ts <= datetime.fromisoformat(p["timestamp"].rstrip("Z")).timestamp() <= to_ts]
    points.sort(key=lambda p: p["timestamp"])

    return _downsample(points), len(file_paths)
