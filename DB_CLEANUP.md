# DB cleanup list

Columns and tables that are retired in code but still exist in the database. Each one is dropped only after the user approves, as its own step in a later release.

## azw_lyrics_videos.blog_id and azw_lyrics_playlists.blog_id

- Retired: 2026-12-27
- Earliest drop date: 2027-01-26
- Reason: videos and playlists now belong to a user (user_id) and no longer to an AZW Lyrics blog. The columns are nullable and are no longer read or written by any code.
- Before dropping: confirm every row has a user_id, confirm nothing reads or writes blog_id, and take a fresh backup first. Dropping is a separate release and needs your approval.
