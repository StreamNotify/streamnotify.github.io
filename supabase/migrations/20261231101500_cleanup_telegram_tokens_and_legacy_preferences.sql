begin;

-- Keep the current category-change preference authoritative before removing
-- the obsolete compatibility column.
update public.channels
set notify_category = true
where notify_selected_categories is true
  and notify_category is not true;

alter table public.channels
  drop column notify_selected_categories;

-- Telegram link tokens are single-use and expire after ten minutes.
-- Remove both expired tokens and already-consumed tokens; keep only valid,
-- unused tokens so active linking flows are not interrupted.
delete from public.streamnotify_telegram_link_tokens
where expires_at <= now()
   or used_at is not null;

-- Telegram messages are Russian-only in StreamNotify.
update public.streamnotify_telegram_accounts
set language = 'ru'
where language is distinct from 'ru';

alter table public.streamnotify_telegram_accounts
  drop constraint if exists streamnotify_telegram_accounts_language_check;

alter table public.streamnotify_telegram_accounts
  add constraint streamnotify_telegram_accounts_language_check
  check (language = 'ru');

-- Run a small hourly cleanup so expired/used link tokens do not accumulate.
do $$
declare
  existing_job record;
begin
  for existing_job in
    select jobid
    from cron.job
    where jobname = 'streamnotify-cleanup-telegram-link-tokens'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;

  perform cron.schedule(
    'streamnotify-cleanup-telegram-link-tokens',
    '0 * * * *',
    $job$
      delete from public.streamnotify_telegram_link_tokens
      where expires_at <= now()
         or used_at is not null;
    $job$
  );
end
$$;

commit;