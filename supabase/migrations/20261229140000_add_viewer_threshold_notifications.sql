alter table public.channels
  add column if not exists notify_viewers boolean not null default false,
  add column if not exists viewer_threshold integer not null default 10000
    check (viewer_threshold between 1 and 100000000);

alter table public.streamhub_channel_states
  add column if not exists viewer_count integer,
  add column if not exists viewer_threshold_notified boolean not null default false;
