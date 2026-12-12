from pydantic import BaseModel


class DiskSpaceOut(BaseModel):
    total_size: str
    used_space: str
    free_space: str
    used_percentage: float
    free_percentage: float
    mount_point: str
    filesystem: str


class DetailedDiskEntryOut(BaseModel):
    filesystem: str
    total_size: str
    used_space: str
    available_space: str
    used_percentage: float
    free_percentage: float
    mount_point: str


class MemoryUsageOut(BaseModel):
    total: str
    used: str
    free: str
    used_percentage: float
    free_percentage: float


class SystemInfoOut(BaseModel):
    platform: str
    arch: str
    hostname: str
    uptime_seconds: float
    uptime_formatted: str
    cpu_count: int
    load_average: list[float]
    python_version: str
    process_uptime_seconds: float
    process_uptime_formatted: str
    memory: MemoryUsageOut


class MetricPointOut(BaseModel):
    timestamp: str
    cpu_percent: float
    memory_used_percent: float
    network_rx_kbps: float
    network_tx_kbps: float


class MetricsHistoryOut(BaseModel):
    points: list[MetricPointOut]
    message: str | None = None
