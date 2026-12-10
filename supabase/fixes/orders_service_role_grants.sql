-- Required for the server-side Admin API to read orders and mark rejected orders.
-- Run in the Supabase SQL Editor only after reviewing the change.
GRANT SELECT, UPDATE ON TABLE public.orders TO service_role;
