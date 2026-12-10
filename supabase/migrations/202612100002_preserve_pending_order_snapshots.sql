-- Preserve the terms captured when an order was submitted.
-- A later admin deactivation/edit must not block approval of an already-paid pending order.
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

  -- Existing snapshots are authoritative even if the package is now inactive.
  -- Legacy orders without snapshots fall back to the current catalog row.
  if o.plan_duration_days is not null and o.plan_link_quota is not null then
    v_days := o.plan_duration_days;
    v_quota := o.plan_link_quota;
  else
    select * into p
    from public.subscription_plans
    where code = o.plan;

    if not found then
      raise exception 'Package details unavailable for legacy order';
    end if;

    v_days := coalesce(o.plan_duration_days, p.duration_days);
    v_quota := coalesce(o.plan_link_quota, p.link_quota);
  end if;

  if v_days <= 0 or v_quota <= 0 then
    raise exception 'Invalid package snapshot';
  end if;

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
