# DB cleanup list

Columns and tables that are retired in code but still exist in the database. Each one is dropped only after the user approves, as its own step in a later release.

## azw_lyrics_playlists.blog_id

- Retired: 2026-12-27
- Earliest drop date: 2027-01-26
- Reason: playlists now belong to a user (user_id) and no longer to an AZW Lyrics blog. The column is nullable. The only code still touching it is delete blog, which sets it to null.
- Before dropping: confirm every row has a user_id, remove the use in delete blog, and take a fresh backup first. Dropping is a separate release and needs your approval.
