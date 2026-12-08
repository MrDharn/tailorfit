// Deletes scan photos older than 24 hours. Triggered every 15 min by pg_cron (supabase/cron.sql).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { json } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return json({ error: 'forbidden' }, 403);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: due, error } = await admin
    .from('scans')
    .select('id, front_path, side_path')
    .is('purged_at', null)
    .lte('expires_at', new Date().toISOString())
    .limit(500);
  if (error) return json({ error: error.message }, 500);
  if (!due?.length) return json({ purged: 0 });

  const paths = due.flatMap((s) => [s.front_path, s.side_path]);
  const { error: rmErr } = await admin.storage.from('scans').remove(paths);
  if (rmErr) return json({ error: rmErr.message }, 500); // keep purged_at null so we retry

  await admin
    .from('scans')
    .update({ purged_at: new Date().toISOString() })
    .in('id', due.map((s) => s.id));

  return json({ purged: due.length });
});
