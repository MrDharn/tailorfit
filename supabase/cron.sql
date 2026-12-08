-- Run ONCE in the Supabase SQL editor after deploying the purge-scans function.
-- Replace <PROJECT_REF> and <CRON_SECRET> (same value you set with `supabase secrets set CRON_SECRET=...`).
-- Deletes every scan photo older than 24h, checked every 15 minutes
-- (so a photo lives at most 24h 15min; tighten the schedule if you want it stricter).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'purge-scan-photos',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/purge-scans',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<CRON_SECRET>'),
    body := '{}'::jsonb
  );
  $$
);
