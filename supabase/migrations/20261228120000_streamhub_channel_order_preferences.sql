create table if not exists public.streamhub_channel_order_preferences (
  owner_kick_id text primary key,
  channel_ids uuid[] not null default '{}'::uuid[],
  updated_at timestamptz not null default now()
);

alter table public.streamhub_channel_order_preferences enable row level security;
revoke all on table public.streamhub_channel_order_preferences from anon, authenticated, public;
grant all on table public.streamhub_channel_order_preferences to service_role;
