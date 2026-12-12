-- Feature 3: owners list books with photos; an admin approves them before they go live.

-- True when the logged-in person is an admin. "security definer" lets it read
-- profiles without being blocked by the profiles privacy rules.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.profiles where id = (select auth.uid())), false);
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Admins can read every profile (to see who listed a book).
create policy "Admins read all profiles" on public.profiles
  for select to authenticated using ((select public.is_admin()));

create table public.books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  author text not null check (char_length(author) between 1 and 100),
  category text not null check (category in (
    'fiction', 'selfHelp', 'motivational', 'psychology', 'history', 'biography',
    'business', 'spiritual', 'examPrep', 'science', 'children', 'hindiLiterature'
  )),
  mrp integer not null check (mrp between 50 and 20000),
  condition text not null check (condition in ('likeNew', 'good', 'fair')),
  -- Paths inside the "book-photos" storage bucket; the first one is the cover.
  photos text[] not null check (cardinality(photos) between 1 and 4),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text check (reject_reason is null or char_length(reject_reason) <= 300),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index books_owner_idx on public.books (owner_id);
create index books_status_idx on public.books (status, created_at desc);

create trigger books_touch_updated_at
  before update on public.books
  for each row execute function public.touch_updated_at();

alter table public.books enable row level security;

-- Everyone (even visitors not logged in) sees approved books; owners see their
-- own in any state; admins see all.
create policy "Read live books" on public.books
  for select to anon, authenticated using (status = 'approved');
create policy "Owners read own books" on public.books
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy "Admins read all books" on public.books
  for select to authenticated using ((select public.is_admin()));

-- Owners add books for themselves, with photos from their own folder only.
create policy "Owners add books" on public.books
  for insert to authenticated
  with check (
    (select auth.uid()) = owner_id
    and (select bool_and(split_part(p, '/', 1) = (select auth.uid())::text) from unnest(photos) as p)
  );

-- Owners can take their own listing down.
create policy "Owners delete own books" on public.books
  for delete to authenticated using ((select auth.uid()) = owner_id);

-- Nobody edits status or review fields directly; admins use review_book() below.
revoke all on public.books from anon, authenticated;
grant select on public.books to anon, authenticated;
grant insert (title, author, category, mrp, condition, photos) on public.books to authenticated;
grant delete on public.books to authenticated;

-- An admin approves a book, or rejects it with a reason the owner will see.
create function public.review_book(book_id uuid, approve boolean, reason text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Only admins can review books' using errcode = '42501';
  end if;
  update public.books
  set status = case when approve then 'approved' else 'rejected' end,
      reject_reason = case when approve then null else left(nullif(trim(reason), ''), 300) end,
      reviewed_by = (select auth.uid()),
      reviewed_at = now()
  where id = book_id;
  if not found then
    raise exception 'Book not found' using errcode = 'P0002';
  end if;
end;
$$;
revoke execute on function public.review_book(uuid, boolean, text) from public, anon;
grant execute on function public.review_book(uuid, boolean, text) to authenticated;

-- Photo storage: anyone can view photos; people upload only into a folder named
-- after their own account id, images up to 5 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-photos', 'book-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Upload own book photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'book-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Storage needs this to let people list and delete their own photos.
create policy "See own book photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'book-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Delete own book photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'book-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
