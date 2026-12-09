-- A J SHORT LINK: correct the 7-day plan quota and harden admin identity check.
-- Safe additive migration: does not drop tables or alter customer records.
create or replace function public.is_aj_admin()
returns boolean
language sql
stable
as $$
  select auth.uid() is not null
     and lower(coalesce(auth.jwt() ->> 'email', '')) = 'noyonhossainaaaaaa@gmail.com';
$$;

create or replace function public.approve_subscription_order(order_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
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
  if o.plan = 'p7' then d := 7; q := 600;
  elsif o.plan = 'p15' then d := 15; q := 500;
  else d := 30; q := 1300;
  end if;
  update public.profiles
  set subscription_expires_at = now() + make_interval(days => d),
      subscription_links_total = q,
      subscription_links_used = 0
  where id = o.user_id;
  update public.orders set status = 'approved' where id = order_id;
end;
$$;
revoke all on function public.approve_subscription_order(uuid) from public, anon;
grant execute on function public.approve_subscription_order(uuid) to authenticated;
