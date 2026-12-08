-- TailorFit schema. Run with `supabase db push`.
-- Money is stored in minor units (cents). Measurements are centimetres.

create extension if not exists "pgcrypto";

-- ---------- profiles ----------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('customer','designer')),
  full_name text,
  phone text,
  stripe_customer_id text,
  created_at timestamptz not null default now()
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name) values (new.id, new.raw_user_meta_data->>'full_name');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid();
$$;

create function public.is_designer() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'designer');
$$;

-- ---------- measurements (the only body data we keep) -------------------------
create table public.measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  height numeric not null,
  shoulder numeric not null,
  bust numeric not null,
  waist numeric not null,
  hip numeric not null,
  arm_length numeric not null,
  back_length numeric not null,
  waist_to_knee numeric not null,
  waist_to_floor numeric not null,
  edited_fields text[] not null default '{}',   -- which values the customer changed by hand
  source text not null default 'ai' check (source in ('ai','manual')),
  created_at timestamptz not null default now()
);
create index on public.measurements (user_id, created_at desc);

-- ---------- scans: only bookkeeping for photos that live <= 24h ----------------
create table public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  front_path text not null,
  side_path text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  purged_at timestamptz
);
create index on public.scans (expires_at) where purged_at is null;

-- ---------- catalogue ---------------------------------------------------------
create table public.fabrics (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  color_hex text not null default '#8B4513',
  image_url text,
  price_per_metre_cents integer not null check (price_per_metre_cents >= 0),
  in_stock boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.designs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  image_url text,
  silhouette text not null default 'aline' check (silhouette in ('aline','sheath','wrap','mermaid','empire')),
  neckline text not null default 'round' check (neckline in ('round','v','square','boat')),
  base_price_cents integer not null check (base_price_cents >= 0),
  metres_by_length jsonb not null default '{"mini":1.5,"knee":2,"midi":2.5,"maxi":3.2}',
  length_adjust_cents jsonb not null default '{"mini":0,"knee":0,"midi":1000,"maxi":2500}',
  sleeve_adjust_cents jsonb not null default '{"sleeveless":0,"short":500,"elbow":800,"long":1200}',
  fit_adjust_cents jsonb not null default '{"fitted":1000,"regular":0,"relaxed":0}',
  lengths text[] not null default '{mini,knee,midi,maxi}',
  sleeves text[] not null default '{sleeveless,short,elbow,long}',
  fits text[] not null default '{fitted,regular,relaxed}',
  fabric_ids uuid[] not null default '{}',        -- empty = every active fabric is allowed
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------- orders ------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity,
  user_id uuid not null references auth.users(id),
  status text not null default 'pending_payment'
    check (status in ('pending_payment','new','cutting','sewing','shipped','cancelled')),
  design_id uuid references public.designs(id),
  fabric_id uuid references public.fabrics(id),
  -- snapshots: the order stays correct even if the catalogue or measurements change later
  design_snapshot jsonb not null,
  fabric_snapshot jsonb not null,
  options jsonb not null,                          -- {length, sleeve, fit}
  measurements_snapshot jsonb not null,
  edited_fields text[] not null default '{}',
  fabric_metres numeric not null,
  price_cents integer not null,
  currency text not null default 'usd',
  customer_name text,
  customer_email text,
  shipping jsonb not null,
  notes text,
  stripe_payment_intent_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.orders (status, created_at desc);
create index on public.orders (user_id, created_at desc);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  at timestamptz not null default now(),
  by_user uuid
);

create function public.orders_log_insert() returns trigger language plpgsql as $$
begin
  insert into public.order_events (order_id, status, by_user) values (new.id, new.status, auth.uid());
  return new;
end $$;
create trigger orders_log_insert after insert on public.orders
  for each row execute function public.orders_log_insert();

create function public.orders_touch_upd() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  if new.status is distinct from old.status then
    insert into public.order_events (order_id, status, by_user) values (new.id, new.status, auth.uid());
  end if;
  return new;
end $$;
create trigger orders_touch_upd before update on public.orders
  for each row execute function public.orders_touch_upd();

-- ---------- row level security ------------------------------------------------
alter table public.profiles enable row level security;
alter table public.measurements enable row level security;
alter table public.scans enable row level security;
alter table public.fabrics enable row level security;
alter table public.designs enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;

-- profiles: own row (cannot change own role), designer reads all
create policy "profile read own or designer" on public.profiles for select
  using (id = auth.uid() or public.is_designer());
create policy "profile update own" on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.my_role());

-- measurements: owner only (designer sees them through the order snapshot)
create policy "measurements own" on public.measurements for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- scans: owner only. The designer never sees photos.
create policy "scans own" on public.scans for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- catalogue: everyone signed in reads active rows; designer manages
create policy "fabrics read" on public.fabrics for select using (active or public.is_designer());
create policy "fabrics designer write" on public.fabrics for all
  using (public.is_designer()) with check (public.is_designer());
create policy "designs read" on public.designs for select using (active or public.is_designer());
create policy "designs designer write" on public.designs for all
  using (public.is_designer()) with check (public.is_designer());

-- orders: customers read their own; only the designer updates (status). Inserts happen
-- in the create-order edge function with the service role, never from the phone.
create policy "orders read own or designer" on public.orders for select
  using (user_id = auth.uid() or public.is_designer());
create policy "orders designer update" on public.orders for update
  using (public.is_designer()) with check (public.is_designer());

create policy "order events read" on public.order_events for select
  using (public.is_designer() or exists (select 1 from public.orders o where o.id = order_id and o.user_id = auth.uid()));

-- designer should only ever see PAID orders in the dashboard list
create view public.dashboard_orders with (security_invoker = true) as
  select * from public.orders where status <> 'pending_payment';

-- realtime for the dashboard
alter publication supabase_realtime add table public.orders;

-- ---------- storage -----------------------------------------------------------
insert into storage.buckets (id, name, public) values ('scans', 'scans', false) on conflict do nothing;
insert into storage.buckets (id, name, public) values ('catalogue', 'catalogue', true) on conflict do nothing;

-- scans/<user_id>/<scan_id>/front.jpg : owner can write and read their own; nobody else
create policy "scans owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "scans owner read" on storage.objects for select to authenticated
  using (bucket_id = 'scans' and (storage.foldername(name))[1] = auth.uid()::text);

-- catalogue images are public to read; only the designer writes
create policy "catalogue designer insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'catalogue' and public.is_designer());
create policy "catalogue designer update" on storage.objects for update to authenticated
  using (bucket_id = 'catalogue' and public.is_designer());
create policy "catalogue designer delete" on storage.objects for delete to authenticated
  using (bucket_id = 'catalogue' and public.is_designer());
