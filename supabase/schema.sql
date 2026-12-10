-- A J SHORT LINK: safer initial database schema
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  trial_started_at timestamptz not null default now(),
  trial_links_total int not null default 20,
  trial_links_used int not null default 0,
  subscription_expires_at timestamptz,
  subscription_links_total int not null default 0,
  subscription_links_used int not null default 0,
  created_at timestamptz not null default now(),
  constraint profiles_trial_used_nonnegative check (trial_links_used >= 0),
  constraint profiles_subscription_used_nonnegative check (subscription_links_used >= 0)
);

create table public.links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slug text unique not null,
  destination_url text not null,
  clicks bigint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  plan text not null check (plan in ('p7','p15','p30')),
  plan_price_usd numeric(10,2),
  plan_duration_days integer,
  plan_link_quota integer,
  payment_method text not null check (payment_method in ('bkash','binance')),
  transaction_id text,
  proof_path text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table public.subscription_plans (
  code text primary key check (code in ('p7','p15','p30')),
  price_usd numeric(10,2) not null check (price_usd > 0),
  duration_days integer not null check (duration_days > 0),
  link_quota integer not null check (link_quota > 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.subscription_plans(code,price_usd,duration_days,link_quota)
values ('p7',2,7,400),('p15',3,15,500),('p30',5,30,1300);

create or replace function public.is_aj_admin()
returns boolean
language sql stable
as $$
  select auth.uid() is not null
     and lower(coalesce(auth.jwt() ->> 'email', '')) = 'noyonhossainaaaaaa@gmail.com';
$$;

-- Create a profile automatically when a new Auth user registers.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, lower(new.email))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.links enable row level security;
alter table public.orders enable row level security;
alter table public.subscription_plans enable row level security;

create policy profiles_select_own_or_admin
on public.profiles for select to authenticated
using (auth.uid() = id or public.is_aj_admin());

-- No direct customer insert/update/delete on profiles: subscription and quota
-- fields are changed only by trusted database functions.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

create policy links_select_own_or_admin
on public.links for select to authenticated
using (auth.uid() = user_id or public.is_aj_admin());

create policy links_update_own
on public.links for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy links_delete_own
on public.links for delete to authenticated
using (auth.uid() = user_id);

revoke all on public.links from anon, authenticated;
grant select, delete on public.links to authenticated;
grant update (destination_url, is_active) on public.links to authenticated;

create policy orders_select_own_or_admin
on public.orders for select to authenticated
using (auth.uid() = user_id or public.is_aj_admin());

create policy orders_insert_pending_own
on public.orders for insert to authenticated
with check (auth.uid() = user_id and status = 'pending' and lower(email) = lower(auth.jwt() ->> 'email'));

create policy orders_admin_update
on public.orders for update to authenticated
using (public.is_aj_admin())
with check (public.is_aj_admin());

revoke all on public.orders from anon, authenticated;
grant select, insert on public.orders to authenticated;
grant update (status) on public.orders to authenticated;

revoke all on public.subscription_plans from anon, authenticated;
grant select, update on public.subscription_plans to authenticated;
create policy subscription_plans_read_active
on public.subscription_plans for select to authenticated
using (is_active = true or public.is_aj_admin());
create policy subscription_plans_admin_update
on public.subscription_plans for update to authenticated
using (public.is_aj_admin())
with check (public.is_aj_admin());

create or replace function public.set_order_plan_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.subscription_plans%rowtype;
begin
  select * into p
  from public.subscription_plans
  where code = new.plan and is_active = true;

  if not found then
    raise exception 'Selected plan is unavailable';
  end if;

  new.plan_price_usd := p.price_usd;
  new.plan_duration_days := p.duration_days;
  new.plan_link_quota := p.link_quota;
  return new;
end;
$$;

revoke all on function public.set_order_plan_snapshot() from public, anon, authenticated;
create trigger orders_snapshot_plan_terms
before insert on public.orders
for each row execute function public.set_order_plan_snapshot();


-- Atomically checks the user's allowance, creates a short link, and consumes one link.
create or replace function public.create_short_link(p_slug text, p_destination_url text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_paid boolean;
  v_trial_end timestamptz;
  v_remaining integer;
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Please sign in';
  end if;
  if p_slug is null or p_slug !~ '^[A-Za-z0-9_-]{4,32}$' then
    raise exception 'Invalid short link code';
  end if;
  if p_destination_url is null or p_destination_url !~ '^https?://' then
    raise exception 'A valid http/https URL is required';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user
  for update;

  if not found then
    raise exception 'Account profile not found';
  end if;

  v_paid := v_profile.subscription_expires_at is not null
            and v_profile.subscription_expires_at > now();

  v_trial_end := v_profile.trial_started_at + interval '3 days';

  if v_paid then
    v_remaining := v_profile.subscription_links_total - v_profile.subscription_links_used;
    if v_remaining <= 0 then raise exception 'Subscription link limit reached'; end if;
  elsif v_trial_end > now() then
    v_remaining := v_profile.trial_links_total - v_profile.trial_links_used;
    if v_remaining <= 0 then raise exception 'Free trial link limit reached'; end if;
  else
    raise exception 'Free trial expired. Please subscribe.';
  end if;

  insert into public.links(user_id, slug, destination_url)
  values (v_user, p_slug, p_destination_url)
  returning id into v_id;

  if v_paid then
    update public.profiles
    set subscription_links_used = subscription_links_used + 1
    where id = v_user;
  else
    update public.profiles
    set trial_links_used = trial_links_used + 1
    where id = v_user;
  end if;

  return v_id;
end;
$$;

-- Called only by the redirect server using the Supabase service-role key.
create or replace function public.increment_link_click(link_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.links set clicks = clicks + 1
  where id = link_id and is_active = true;
$$;

create or replace function public.approve_subscription_order(order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  p public.subscription_plans%rowtype;
  d integer;
  q integer;
begin
  if not public.is_aj_admin() then
    raise exception 'Not authorized';
  end if;

  select * into o from public.orders where id = order_id for update;
  if not found or o.status <> 'pending' then
    raise exception 'Order not pending';
  end if;

  select * into p from public.subscription_plans where code = o.plan and is_active = true;
  if not found then raise exception 'Selected plan is unavailable'; end if;
  d := coalesce(o.plan_duration_days, p.duration_days);
  q := coalesce(o.plan_link_quota, p.link_quota);

  update public.profiles
  set subscription_expires_at = now() + make_interval(days => d),
      subscription_links_total = q,
      subscription_links_used = 0
  where id = o.user_id;

  update public.orders set status = 'approved' where id = order_id;
end;
$$;

revoke all on function public.create_short_link(text,text) from public, anon;
grant execute on function public.create_short_link(text,text) to authenticated;

revoke all on function public.increment_link_click(uuid) from public, anon, authenticated;
grant execute on function public.increment_link_click(uuid) to service_role;

revoke all on function public.approve_subscription_order(uuid) from public, anon;
grant execute on function public.approve_subscription_order(uuid) to authenticated;

insert into storage.buckets(id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do nothing;

create policy payment_proof_upload_own
on storage.objects for insert to authenticated
with check (
  bucket_id = 'payment-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy payment_proof_read_own_or_admin
on storage.objects for select to authenticated
using (
  bucket_id = 'payment-proofs'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_aj_admin()
  )
);
