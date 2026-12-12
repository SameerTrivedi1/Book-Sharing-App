-- Newer Supabase projects don't give the website access to new tables
-- automatically, so say it explicitly: logged-in people may read profiles
-- (row-level security still limits them to their own row).
grant select on public.profiles to authenticated;
