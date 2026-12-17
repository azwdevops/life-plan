import os
from decouple import config, Config, RepositoryEnv
from pydantic_settings import BaseSettings, SettingsConfigDict

# Get the project root directory (life-plan folder)
_project_root = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
_env_file = os.path.join(_project_root, ".env")

# Create a config instance that reads from the .env file in project root
_env_config = Config(RepositoryEnv(_env_file))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=_env_file,
        extra="ignore",  # Ignore extra environment variables that don't match field names
    )

    DATABASE_URL: str = _env_config("LIFE_PLAN_DATABASE_URL")
    OPENROUTER_API_KEY: str = _env_config("OPENROUTER_API_KEY")

    # YouTube channel management (Google OAuth). One app-level client id/secret/
    # redirect covers every Gmail account a user connects - each connected account
    # gets its own access/refresh token pair, stored per-account in the DB.
    # Optional at startup - the "Connect account" endpoint returns a clear error
    # if these are unset, rather than crashing the whole app before they're configured.
    GOOGLE_CLIENT_ID: str = _env_config("LIFE_PLAN_GOOGLE_CLIENT_ID", default="")
    GOOGLE_CLIENT_SECRET: str = _env_config("LIFE_PLAN_GOOGLE_CLIENT_SECRET", default="")
    # Must exactly match an "Authorized redirect URI" on the Google Cloud OAuth
    # client (e.g. http://localhost:8000/api/v1/youtube/oauth/callback in dev).
    GOOGLE_OAUTH_REDIRECT_URI: str = _env_config("LIFE_PLAN_GOOGLE_OAUTH_REDIRECT_URI", default="")
    # Where to send the browser back to after the OAuth callback completes.
    FRONTEND_URL: str = _env_config("LIFE_PLAN_FRONTEND_URL", default="http://localhost:3000")

    # Backup Management (Ops Guardian) - Google Drive uploads via a service account
    # (not the OAuth flow above). Optional at startup - backup endpoints return a
    # clear error if unset, rather than crashing the whole app before they're configured.
    GOOGLE_DRIVE_SCOPE: str = _env_config("LIFE_PLAN_GOOGLE_DRIVE_SCOPE", default="https://www.googleapis.com/auth/drive")
    GOOGLE_DRIVE_SERVICE_ACCOUNT_FILE: str = _env_config("SERVICE_ACCOUNT_FILE", default="")

    # Optional - only needed if a MongoDB backup config is ever added. PostgreSQL backups
    # reuse DATABASE_URL above instead of needing their own credentials here.
    MONGO_HOST: str = _env_config("LIFE_PLAN_MONGO_HOST", default="")
    MONGO_USER: str = _env_config("LIFE_PLAN_MONGO_USER", default="")
    MONGO_PASSWORD: str = _env_config("LIFE_PLAN_MONGO_PASSWORD", default="")

    # Celery broker (RabbitMQ) - offloads long-running Ops Guardian backup tasks off the
    # API process. Reuses an existing app's RabbitMQ vhost/user; life-plan's tasks are kept
    # separate via the "life_plan" queue name (see server/celery_app.py), not a dedicated vhost.
    CELERY_BROKER_URL: str = _env_config("LIFE_PLAN_CELERY_BROKER_URL", default="")


settings = Settings()
