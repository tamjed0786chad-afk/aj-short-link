-- Database-backed subscription plan catalog for customer display and Admin editing.
-- Additive migration: preserves existing orders and subscriptions.

create table if not exists public.subscription_plans (
  code text primary key check (code in ('p7','p15','p30')),
  price_usd numeric(10,2) not null check (price_usd > 0),
  duration_days integer not null check (duration_days > 0),
  link_quota integer not null check (link_quota > 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.subscription_plans(code,price_usd,duration_days,link_quota,is_active)
values
  ('p7',2,7,400,true),
  ('p15',3,15,500,true),
  ('p30',5,30,1300,true)
on conflict (code) do nothing;

alter table public.subscription_plans enable row level security;
revoke all on public.subscription_plans from anon, authenticated;
grant select, update on public.subscription_plans to authenticated;

drop policy if exists subscription_plans_read_active on public.subscription_plans;
create policy subscription_plans_read_active
on public.subscription_plans for select to authenticated
using (is_active = true or public.is_aj_admin());

drop policy if exists subscription_plans_admin_update on public.subscription_plans;
create policy subscription_plans_admin_update
on public.subscription_plans for update to authenticated
using (public.is_aj_admin())
with check (public.is_aj_admin());

-- Snapshot the plan terms at order submission so later plan edits cannot alter an existing purchase.
alter table public.orders add column if not exists plan_price_usd numeric(10,2);
alter table public.orders add column if not exists plan_duration_days integer;
alter table public.orders add column if not exists plan_link_quota integer;

-- The database, not browser input, assigns the exact terms for each new order.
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
drop trigger if exists orders_snapshot_plan_terms on public.orders;
create trigger orders_snapshot_plan_terms
before insert on public.orders
for each row execute function public.set_order_plan_snapshot();

-- Approval uses the order snapshot; legacy orders fall back to the current plan catalog.
create or replace function public.approve_subscription_order(order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  p public.subscription_plans%rowtype;
  v_days integer;
  v_quota integer;
begin
  if not public.is_aj_admin() then
    raise exception 'Not authorized';
  end if;

  select * into o
  from public.orders
  where id = order_id
  for update;

  if not found or o.status <> 'pending' then
    raise exception 'Order not pending';
  end if;

  select * into p
  from public.subscription_plans
  where code = o.plan and is_active = true;

  if not found then
    raise exception 'Selected plan is unavailable';
  end if;

  v_days := coalesce(o.plan_duration_days, p.duration_days);
  v_quota := coalesce(o.plan_link_quota, p.link_quota);

  update public.profiles
  set subscription_expires_at = now() + make_interval(days => v_days),
      subscription_links_total = v_quota,
      subscription_links_used = 0
  where id = o.user_id;

  update public.orders
  set status = 'approved'
  where id = order_id;
end;
$$;

revoke all on function public.approve_subscription_order(uuid) from public, anon;
grant execute on function public.approve_subscription_order(uuid) to authenticated;
