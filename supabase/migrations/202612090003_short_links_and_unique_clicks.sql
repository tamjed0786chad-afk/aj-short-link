-- Track total and unique link visits without changing existing short URLs.
alter table public.links add column if not exists unique_clicks bigint not null default 0;

create table if not exists public.link_unique_visitors (
  link_id uuid not null references public.links(id) on delete cascade,
  visitor_id uuid not null,
  first_clicked_at timestamptz not null default now(),
  primary key (link_id, visitor_id)
);

alter table public.link_unique_visitors enable row level security;
revoke all on public.link_unique_visitors from public, anon, authenticated;

create or replace function public.record_link_click(p_link_id uuid, p_visitor_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare added integer;
begin
  insert into public.link_unique_visitors(link_id, visitor_id)
  values (p_link_id, p_visitor_id)
  on conflict (link_id, visitor_id) do nothing;
  get diagnostics added = row_count;
  update public.links
  set clicks = clicks + 1, unique_clicks = unique_clicks + added
  where id = p_link_id and is_active = true;
end;
$$;

revoke all on function public.record_link_click(uuid, uuid) from public, anon, authenticated;
grant execute on function public.record_link_click(uuid, uuid) to service_role;
grant select on public.links to service_role;
