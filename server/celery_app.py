from celery import Celery

from core.config import settings

app = Celery("life_plan", broker=settings.CELERY_BROKER_URL, include=["tasks_backup"])

app.conf.task_default_queue = "life_plan"
app.conf.task_ignore_result = True
