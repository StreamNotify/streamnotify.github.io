# Supabase project files

## Current database schema

- `schema.sql` is a reference snapshot of the application-owned objects in the live Supabase project's `public` schema.
- The live Supabase database is the source of truth for the currently deployed schema.
- `schema.sql` is not a migration and must not be applied blindly to the live project. Review it before using it to recreate or compare a database.
- The snapshot excludes Supabase-managed schemas, user data, Auth settings, secrets/Vault contents, Cron jobs, and deployed Edge Function code.

## How to make future database changes

1. Inspect the live Supabase database first: tables, columns, constraints, indexes, RLS, policies, functions, triggers, grants, and dependent Edge Functions/site code.
2. Agree on the intended change and assess its effect on existing user data and application behavior.
3. Apply the change to the live project using the Supabase tooling, then verify it with read-only SQL checks and relevant application tests.
4. Refresh `schema.sql` from the resulting live schema and commit the updated snapshot with a clear message.
5. Update the relevant Edge Function source in this repository as well as the deployed function. Do not assume a deployed function is backed up here unless its source is committed.

## Migration history

The historical files previously stored in `migrations/` were incomplete and did not match the live project's migration history. They have been removed from this repository to avoid treating them as a reliable replay sequence. The applied migration history remains recorded in Supabase itself.

This repository now keeps a current schema reference rather than a misleading partial migration chain. For production recovery, also use Supabase's managed backups; this SQL snapshot is not a data backup.
