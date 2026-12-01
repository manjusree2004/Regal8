-- Speed: the app shell reads "my unread notifications, newest first" on every page open and
-- whenever the tab regains focus. The only existing index on notifications is the partial
-- dedupe index (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL, which this lookup cannot use.
-- Safe to run more than once. Does not change any data.
create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;
