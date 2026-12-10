-- Security hardening and RLS policy init-plan optimization.
-- Preserve the existing row-access rules while avoiding per-row JWT lookups.

create or replace function public.is_aj_admin()
returns boolean
language sql
stable
set search_path = pg_catalog, auth
as $$
  select auth.uid() is not null
     and lower(coalesce(auth.jwt() ->> 'email', '')) = 'noyonhossainaaaaaa@gmail.com';
$$;

-- These functions are only used internally by the signup trigger / guarded admin RPCs.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.aj_admin_authorized() from public, anon, authenticated;

drop policy if exists links_delete_own on public.links;
create policy links_delete_own on public.links
for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists links_select_own_or_admin on public.links;
create policy links_select_own_or_admin on public.links
for select to authenticated
using (((select auth.uid()) = user_id) or (select public.is_aj_admin()));

drop policy if exists links_update_own on public.links;
create policy links_update_own on public.links
for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists orders_insert_pending_own on public.orders;
create policy orders_insert_pending_own on public.orders
for insert to authenticated
with check (
  (select auth.uid()) = user_id
  and status = 'pending'
  and lower(email) = lower((select auth.jwt() ->> 'email'))
);

drop policy if exists orders_select_own_or_admin on public.orders;
create policy orders_select_own_or_admin on public.orders
for select to authenticated
using (((select auth.uid()) = user_id) or (select public.is_aj_admin()));

drop policy if exists profiles_select_own_or_admin on public.profiles;
create policy profiles_select_own_or_admin on public.profiles
for select to authenticated
using (((select auth.uid()) = id) or (select public.is_aj_admin()));

-- Keep payment proof access restricted to the owner and the allowlisted admin.
drop policy if exists payment_proof_read_own_or_admin on storage.objects;
create policy payment_proof_read_own_or_admin on storage.objects
for select to authenticated
using (
  bucket_id = 'payment-proofs'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.is_aj_admin())
  )
);

drop policy if exists payment_proof_upload_own on storage.objects;
create policy payment_proof_upload_own on storage.objects
for insert to authenticated
with check (
  bucket_id = 'payment-proofs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
