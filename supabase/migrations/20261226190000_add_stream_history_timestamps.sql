alter table public.streamhub_channel_states
  add column if not exists last_stream_started_at timestamptz,
  add column if not exists last_stream_ended_at timestamptz;
