-- A J SHORT LINK: correct the 7-day $2 package to 600 links.
-- Apply once in Supabase SQL Editor after reviewing. Existing customer data is preserved.
-- Ensure the server-side Admin API can read orders and mark rejected orders.
GRANT SELECT, UPDATE ON TABLE public.orders TO service_role;
-- Safe additive migration. Does not drop tables or modify existing customer subscriptions.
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

-- Refresh the admin directory RPC so current $2 accounts show the new quota.
create or replace function public.aj_admin_list_registered_users()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  result jsonb;
begin
  if not public.aj_admin_authorized() then
    raise exception 'Admin access denied' using errcode = '42501';
  end if;

  with account_rows as (
    select
      u.id,
      u.email,
      u.created_at,
      nullif(to_jsonb(p)->>'trial_started_at', '')::timestamptz as trial_started_at,
      coalesce(nullif(to_jsonb(p)->>'trial_links_total', '')::integer, 20) as trial_links_total,
      coalesce(nullif(to_jsonb(p)->>'trial_links_used', '')::integer, 0) as trial_links_used,
      nullif(to_jsonb(p)->>'subscription_expires_at', '')::timestamptz as subscription_expires_at,
      coalesce(nullif(to_jsonb(p)->>'subscription_links_total', '')::integer, 0) as subscription_links_total,
      coalesce(nullif(to_jsonb(p)->>'subscription_links_used', '')::integer, 0) as subscription_links_used
    from auth.users u
    left join public.profiles p on p.id = u.id
  ),
  classified as (
    select *,
      case
        when subscription_expires_at > now() then 'PAID'
        when trial_started_at is not null
          and trial_started_at + interval '3 days' > now() then 'FREE'
        else 'EXPIRED'
      end as account_status,
      case
        when subscription_expires_at > now()
          then greatest(0, ceil(extract(epoch from (subscription_expires_at - now())) / 86400)::integer)
        when trial_started_at is not null
          and trial_started_at + interval '3 days' > now()
          then greatest(0, ceil(extract(epoch from (trial_started_at + interval '3 days' - now())) / 86400)::integer)
        else 0
      end as days_remaining,
      case
        when subscription_expires_at > now()
          then greatest(0, subscription_links_total - subscription_links_used)
        when trial_started_at is not null
          and trial_started_at + interval '3 days' > now()
          then greatest(0, trial_links_total - trial_links_used)
        else 0
      end as links_remaining,
      case
        when subscription_expires_at > now()
          then subscription_links_used
        else trial_links_used
      end as links_used
    from account_rows
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', id,
        'email', email,
        'registered_at', created_at,
        'status', account_status,
        'plan_type',
          case
            when account_status = 'PAID' then 'PAID'
            when account_status = 'FREE' then 'FREE TRIAL'
            else 'EXPIRED'
          end,
        'package_name',
          case
            when account_status = 'FREE' then 'Free Trial · 20 links · 3 days'
            when account_status = 'PAID' and subscription_links_total = 600 then '$2 · 600 links · 7 days'
            when account_status = 'PAID' and subscription_links_total = 400 then '$2 · 400 links · 7 days (legacy)'
            when account_status = 'PAID' and subscription_links_total = 500 then '$3 · 500 links · 15 days'
            when account_status = 'PAID' and subscription_links_total = 1300 then '$5 · 1,300 links · 30 days'
            when account_status = 'PAID' then 'Paid subscription'
            else 'No active plan'
          end,
        'days_remaining', days_remaining,
        'links_used', links_used,
        'links_remaining', links_remaining,
        'links_created',
          (select count(*)::integer
           from public.links l
           where l.user_id = classified.id)
      )
      order by created_at desc
    ),
    '[]'::jsonb
  )
  into result
  from classified;

  return result;
end;
$$;

revoke all on function public.aj_admin_list_registered_users() from public;
grant execute on function public.aj_admin_list_registered_users() to authenticated;

create or replace function public.aj_admin_list_live_accounts()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  all_accounts jsonb;
begin
  if not public.aj_admin_authorized() then
    raise exception 'Admin access denied' using errcode = '42501';
  end if;

  all_accounts := public.aj_admin_list_registered_users();

  return coalesce(
    (
      select jsonb_agg(entry)
      from jsonb_array_elements(all_accounts) as entries(entry)
      where entry->>'status' in ('FREE', 'PAID')
    ),
    '[]'::jsonb
  );
end;
$$;

revoke all on function public.aj_admin_list_live_accounts() from public;
grant execute on function public.aj_admin_list_live_accounts() to authenticated;
