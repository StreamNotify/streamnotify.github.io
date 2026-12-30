alter table public.channels
  add column if not exists notify_stream_title boolean not null default false;

alter table public.streamhub_channel_states
  add column if not exists stream_title text;
