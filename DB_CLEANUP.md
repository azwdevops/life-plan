# DB cleanup list

Columns and tables that are retired in code but still exist in the database. Each one is dropped only after the user approves, as its own step in a later release.

## azw_lyrics_videos.resume_seconds

- Retired: 2026-12-27
- Earliest drop date: 2027-01-26
- Reason: added for resume-where-you-left-off on the AZW Lyrics videos, then dropped from the plan. Cross-device resume lives on the YouTube Videos page (youtube_watch_videos.resume_seconds), so this column is never read or written.
- Before dropping: confirm nothing reads or writes it, and take a fresh backup first.

## azw_lyrics_videos.blog_id and azw_lyrics_playlists.blog_id

- Retired: 2026-12-27
- Earliest drop date: 2027-01-26
- Reason: videos and playlists now belong to a user (user_id) and no longer to an AZW Lyrics blog. The columns are nullable and are no longer read or written by any code.
- Before dropping: confirm every row has a user_id, confirm nothing reads or writes blog_id, and take a fresh backup first. Dropping is a separate release and needs your approval.
