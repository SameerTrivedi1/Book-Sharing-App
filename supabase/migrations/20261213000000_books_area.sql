-- Feature 4: browse books by area. A book's area is its owner's area (a Kanpur
-- neighbourhood, never the street address), copied onto the book so visitors can
-- filter by it without seeing anyone's profile.

alter table public.books add column area text;

update public.books b set area = p.area from public.profiles p where p.id = b.owner_id;

-- Fill in the area when a book is listed.
create function public.set_book_area() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.area = (select area from public.profiles where id = new.owner_id);
  return new;
end;
$$;

create trigger books_set_area
  before insert on public.books
  for each row execute function public.set_book_area();

-- Keep it up to date when the owner moves to another area.
create function public.sync_book_area() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.books set area = new.area where owner_id = new.id;
  return new;
end;
$$;

create trigger profiles_sync_book_area
  after update of area on public.profiles
  for each row when (old.area is distinct from new.area)
  execute function public.sync_book_area();

create index books_live_category_idx on public.books (category, created_at desc) where status = 'approved';
create index books_live_area_idx on public.books (area, created_at desc) where status = 'approved';
