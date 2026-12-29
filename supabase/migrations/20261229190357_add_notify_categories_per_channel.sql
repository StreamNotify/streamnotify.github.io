alter table public.channels
  add column if not exists notify_categories jsonb not null default '[]'::jsonb;

alter table public.channels
  drop constraint if exists channels_notify_categories_array_check;

alter table public.channels
  add constraint channels_notify_categories_array_check
  check (jsonb_typeof(notify_categories) = 'array');