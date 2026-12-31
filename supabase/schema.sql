-- StreamNotify: snapshot of the live application schema in Supabase.
-- Captured from project srzyvxhmdrobxaeesgna on 2026-12-31.
--
-- IMPORTANT:
-- This file is a REFERENCE SNAPSHOT, not an automatically-run migration.
-- It documents the current application-owned objects in schema public.
-- It intentionally does not include Supabase-managed schemas, data, secrets,
-- Vault contents, Auth configuration, Edge Function deployments, or Cron jobs.
-- Before applying any SQL from this file to another project, review it first.

begin;

create table if not exists public.channels (
  id uuid not null default gen_random_uuid(),
  name text not null,
  url text not null,
  platform text not null,
  created_at timestamp with time zone not null default now(),
  owner_kick_id text,
  notify_live boolean not null default true,
  notify_category boolean not null default false,
  notify_viewers boolean not null default false,
  viewer_threshold integer not null default 10000,
  notify_categories jsonb not null default '[]'::jsonb,
  notify_stream_title boolean not null default false,
  constraint channels_pkey primary key (id),
  constraint channels_name_check check (char_length(name) >= 1 and char_length(name) <= 60),
  constraint channels_notify_categories_array_check check (jsonb_typeof(notify_categories) = 'array'),
  constraint channels_platform_check check (platform = any (array['Twitch'::text, 'Kick'::text])),
  constraint channels_url_check check (url ~* '^https?://'::text),
  constraint channels_viewer_threshold_check check (viewer_threshold >= 1 and viewer_threshold <= 100000000)
);

create table if not exists public.streamnotify_channel_states (
  channel_id uuid not null,
  owner_kick_id text not null,
  status text not null,
  updated_at timestamp with time zone not null default now(),
  category text,
  last_stream_started_at timestamp with time zone,
  last_stream_ended_at timestamp with time zone,
  viewer_count integer,
  viewer_threshold_notified boolean not null default false,
  stream_title text,
  constraint streamnotify_channel_states_pkey primary key (channel_id),
  constraint streamnotify_channel_states_channel_id_fkey
    foreign key (channel_id) references public.channels(id) on delete cascade,
  constraint streamnotify_channel_states_status_check
    check (status = any (array['online'::text, 'offline'::text, 'error'::text]))
);

create table if not exists public.streamnotify_push_subscriptions (
  id uuid not null default gen_random_uuid(),
  owner_kick_id text not null,
  endpoint text not null,
  subscription jsonb not null,
  created_at timestamp with time zone not null default now(),
  constraint streamnotify_push_subscriptions_pkey primary key (id),
  constraint streamnotify_push_subscriptions_endpoint_key unique (endpoint)
);

create table if not exists public.streamnotify_telegram_accounts (
  owner_kick_id text not null,
  chat_id bigint not null,
  username text,
  first_name text,
  linked_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  language text not null default 'ru'::text,
  constraint streamnotify_telegram_accounts_pkey primary key (owner_kick_id),
  constraint streamnotify_telegram_accounts_chat_id_key unique (chat_id),
  constraint streamnotify_telegram_accounts_language_check check (language = 'ru'::text)
);

create table if not exists public.streamnotify_telegram_link_tokens (
  token_hash text not null,
  owner_kick_id text not null,
  expires_at timestamp with time zone not null,
  used_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  constraint streamnotify_telegram_link_tokens_pkey primary key (token_hash)
);

create index if not exists channels_owner_created_idx
  on public.channels using btree (owner_kick_id, created_at desc);
create unique index if not exists channels_owner_url_key
  on public.channels using btree (owner_kick_id, url)
  where (owner_kick_id is not null);
create index if not exists streamnotify_channel_states_owner_idx
  on public.streamnotify_channel_states using btree (owner_kick_id);
create index if not exists streamnotify_push_subscriptions_owner_idx
  on public.streamnotify_push_subscriptions using btree (owner_kick_id);
create index if not exists streamnotify_telegram_link_tokens_expiry_idx
  on public.streamnotify_telegram_link_tokens using btree (expires_at);

alter table public.channels enable row level security;
alter table public.streamnotify_channel_states enable row level security;
alter table public.streamnotify_push_subscriptions enable row level security;
alter table public.streamnotify_telegram_accounts enable row level security;
alter table public.streamnotify_telegram_link_tokens enable row level security;

-- Current live database has no RLS policies on these application tables.
-- Access is granted to service_role; do not add client roles without reviewing RLS.
grant all on table public.channels to service_role;
grant all on table public.streamnotify_channel_states to service_role;
grant all on table public.streamnotify_push_subscriptions to service_role;
grant all on table public.streamnotify_telegram_accounts to service_role;
grant all on table public.streamnotify_telegram_link_tokens to service_role;

-- Automatically enable RLS on newly created public tables.
create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
declare
  cmd record;
begin
  for cmd in
    select *
    from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
  loop
    if cmd.schema_name is not null
      and cmd.schema_name = 'public'
      and cmd.schema_name not in ('pg_catalog', 'information_schema')
      and cmd.schema_name not like 'pg_toast%'
      and cmd.schema_name not like 'pg_temp%'
    then
      begin
        execute format('alter table if exists %s enable row level security', cmd.object_identity);
        raise log 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      exception
        when others then
          raise log 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
          raise;
      end;
    else
      raise log 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)',
        cmd.object_identity, cmd.schema_name;
    end if;
  end loop;
end;
$function$;

-- The live event trigger is named ensure_rls and runs on ddl_command_end.
create event trigger ensure_rls
  on ddl_command_end
  execute function public.rls_auto_enable();

commit;
