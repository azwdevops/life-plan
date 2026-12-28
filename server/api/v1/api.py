from fastapi import APIRouter

from api.v1.endpoints import (
    test,
    auth,
    accounts,
    transactions,
    reports,
    feedback,
    upcoming_expenses,
    game,
    self_discovery_assessments,
    run_sessions,
    investments,
    feasibility_projects,
    shares_feasibility,
    game_save,
    resumes,
    time_entries,
    time_tracker_subjects,
    time_tracker_active_session,
    reading_library,
    productivity_blog,
    ai_schedule,
    pending_work,
    low_energy_items,
    ideas,
    discipline,
    daily_productive_items,
    user_api_credentials,
    azw_books,
    youtube,
    youtube_promotion,
    youtube_watch_videos,
    linkedin,
    ops_guardian_projects,
    ops_guardian_logs,
    system_monitor,
    ops_guardian_issues,
    ops_guardian_backup,
    azw_lyrics,
    youtube_media,
    leetcode,
    publishing,
)

api_router = APIRouter()
api_router.include_router(test.router, prefix="/test", tags=["test"])
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(accounts.router, prefix="/accounts", tags=["accounts"])
api_router.include_router(transactions.router, prefix="/transactions", tags=["transactions"])
api_router.include_router(reports.router, prefix="/reports", tags=["reports"])
api_router.include_router(feedback.router, prefix="/feedback", tags=["feedback"])
api_router.include_router(upcoming_expenses.router, prefix="/upcoming-expenses", tags=["upcoming-expenses"])
api_router.include_router(game.router, prefix="/game", tags=["game"])
api_router.include_router(
    self_discovery_assessments.router,
    prefix="/game/self-discovery",
    tags=["game"],
)
api_router.include_router(run_sessions.router, prefix="/run-sessions", tags=["run-sessions"])
api_router.include_router(investments.router, prefix="/investments", tags=["investments"])
api_router.include_router(feasibility_projects.router, prefix="/investments", tags=["investments"])
api_router.include_router(shares_feasibility.router, prefix="/investments", tags=["investments"])
api_router.include_router(game_save.router, prefix="/investments", tags=["investments"])
api_router.include_router(resumes.router, prefix="/resumes", tags=["resumes"])
api_router.include_router(time_entries.router, prefix="/time-entries", tags=["time-entries"])
api_router.include_router(
    time_tracker_subjects.router,
    prefix="/time-tracker-subjects",
    tags=["time-tracker-subjects"],
)
api_router.include_router(
    time_tracker_active_session.router,
    prefix="/time-tracker",
    tags=["time-tracker-active-session"],
)
api_router.include_router(reading_library.router, prefix="/reading-library", tags=["reading-library"])
api_router.include_router(
    productivity_blog.router,
    prefix="/productivity-blog",
    tags=["productivity-blog"],
)
api_router.include_router(
    ai_schedule.router,
    prefix="/ai-schedule",
    tags=["ai-schedule"],
)
api_router.include_router(
    pending_work.router,
    prefix="/pending-work",
    tags=["pending-work"],
)
api_router.include_router(
    low_energy_items.router,
    prefix="/low-energy-items",
    tags=["low-energy-items"],
)
api_router.include_router(
    ideas.router,
    prefix="/ideas",
    tags=["ideas"],
)
api_router.include_router(
    discipline.router,
    prefix="/discipline",
    tags=["discipline"],
)
api_router.include_router(
    daily_productive_items.router,
    prefix="/daily-productive-items",
    tags=["daily-productive-items"],
)
api_router.include_router(
    user_api_credentials.router,
    prefix="/settings",
    tags=["settings"],
)
api_router.include_router(
    azw_books.router,
    prefix="/azw-books",
    tags=["azw-books"],
)
api_router.include_router(
    youtube.router,
    prefix="/youtube",
    tags=["youtube"],
)
api_router.include_router(
    youtube_promotion.router,
    prefix="/youtube-promotion",
    tags=["youtube-promotion"],
)
api_router.include_router(
    youtube_watch_videos.router,
    prefix="/youtube-watch-videos",
    tags=["youtube-watch-videos"],
)
api_router.include_router(
    linkedin.router,
    prefix="/linkedin",
    tags=["linkedin"],
)
api_router.include_router(
    ops_guardian_projects.router,
    prefix="/ops-guardian/projects",
    tags=["ops-guardian-projects"],
)
api_router.include_router(
    ops_guardian_logs.router,
    prefix="/ops-guardian/logs",
    tags=["ops-guardian-logs"],
)
api_router.include_router(
    system_monitor.router,
    prefix="/ops-guardian/system-monitor",
    tags=["ops-guardian-system-monitor"],
)
api_router.include_router(
    ops_guardian_issues.router,
    prefix="/ops-guardian/issues",
    tags=["ops-guardian-issues"],
)
api_router.include_router(
    ops_guardian_backup.router,
    prefix="/ops-guardian/backups",
    tags=["ops-guardian-backups"],
)
api_router.include_router(
    azw_lyrics.router,
    prefix="/azw-lyrics",
    tags=["azw-lyrics"],
)
api_router.include_router(
    youtube_media.router,
    prefix="/youtube-media",
    tags=["youtube-media"],
)
api_router.include_router(
    leetcode.router,
    prefix="/leetcode",
    tags=["leetcode"],
)
api_router.include_router(
    publishing.router,
    prefix="/publishing",
    tags=["publishing"],
)
