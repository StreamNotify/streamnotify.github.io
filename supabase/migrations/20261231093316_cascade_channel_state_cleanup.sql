-- Remove orphaned per-user channel state and keep it in sync on future deletes.
-- The FK is intentionally on channel_id only: each channel row is already
-- owned by exactly one Kick account, and the Edge Function scopes deletes
-- by both channel id and authenticated owner.
delete from public.streamhub_channel_states s
where not exists (
  select 1
  from public.channels c
  where c.id = s.channel_id
);

alter table public.streamhub_channel_states
  add constraint streamhub_channel_states_channel_id_fkey
  foreign key (channel_id)
  references public.channels (id)
  on delete cascade;
