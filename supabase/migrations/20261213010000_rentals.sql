-- Feature 5: renting. A renter asks to rent a book for 7, 14, 21 or 30 days; the
-- owner accepts or declines. Prices are worked out here in the database, so nobody
-- can send in their own price. Payment, hand-over and return come in later features.

-- Rental fee: a share of MRP, rounded, never below the minimum (pricing model v1).
create function public.rental_fee(mrp integer, days integer) returns integer
language sql immutable set search_path = '' as $$
  select greatest(
    round(mrp * (case days when 7 then 10 when 14 then 15 when 21 then 20 when 30 then 25 end) / 100.0)::integer,
    case days when 7 then 30 when 14 then 45 when 21 then 60 when 30 then 75 end
  );
$$;

-- Deposit: the full MRP for new renters, half after 3 clean returns.
create function public.rental_deposit(mrp integer, clean_returns integer) returns integer
language sql immutable set search_path = '' as $$
  select case when clean_returns >= 3 then round(mrp * 0.5)::integer else mrp end;
$$;

-- A book is unavailable while it is promised to or with a renter.
alter table public.books add column is_available boolean not null default true;

create table public.rentals (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references public.books (id) on delete cascade,
  renter_id uuid not null references public.profiles (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  days integer not null check (days in (7, 14, 21, 30)),
  fee integer not null check (fee > 0),
  deposit integer not null check (deposit >= 0),
  owner_share integer not null check (owner_share >= 0),
  -- requested → accepted or declined or cancelled. Later features add paid,
  -- handed_over, returned and closed.
  status text not null default 'requested'
    check (status in ('requested', 'accepted', 'declined', 'cancelled', 'paid', 'handed_over', 'returned', 'closed')),
  -- Shown to the owner when deciding, without opening up the renter's whole profile.
  renter_name text not null,
  renter_area text,
  decline_reason text check (decline_reason is null or char_length(decline_reason) <= 300),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index rentals_renter_idx on public.rentals (renter_id, created_at desc);
create index rentals_owner_idx on public.rentals (owner_id, created_at desc);
create index rentals_book_idx on public.rentals (book_id, status);
-- One open request per renter per book.
create unique index rentals_one_open_request on public.rentals (book_id, renter_id) where status = 'requested';

create trigger rentals_touch_updated_at
  before update on public.rentals
  for each row execute function public.touch_updated_at();

alter table public.rentals enable row level security;

create policy "Renters and owners read their rentals" on public.rentals
  for select to authenticated
  using ((select auth.uid()) in (renter_id, owner_id) or (select public.is_admin()));

-- No direct writes: everything goes through the functions below.
revoke all on public.rentals from anon, authenticated;
grant select on public.rentals to authenticated;

-- Ask to rent a book. Returns the new rental's id.
create function public.request_rental(book_id uuid, days integer) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  b public.books;
  p public.profiles;
  new_id uuid;
  fee integer;
begin
  if me is null then raise exception 'not_logged_in' using errcode = '42501'; end if;
  if days not in (7, 14, 21, 30) then raise exception 'bad_period' using errcode = '22023'; end if;

  select * into b from public.books where id = request_rental.book_id for update;
  if not found or b.status <> 'approved' then raise exception 'book_not_found' using errcode = 'P0002'; end if;
  if b.owner_id = me then raise exception 'own_book' using errcode = '42501'; end if;
  if not b.is_available then raise exception 'not_available' using errcode = '55000'; end if;

  select * into p from public.profiles where id = me;
  if p.area is null or p.phone is null then raise exception 'profile_incomplete' using errcode = '22023'; end if;

  if exists (select 1 from public.rentals r
             where r.book_id = b.id and r.renter_id = me and r.status = 'requested') then
    raise exception 'already_requested' using errcode = '23505';
  end if;

  fee := public.rental_fee(b.mrp, days);
  insert into public.rentals (book_id, renter_id, owner_id, days, fee, deposit, owner_share, renter_name, renter_area)
  values (b.id, me, b.owner_id, days, fee, public.rental_deposit(b.mrp, p.clean_returns),
          round(fee * 0.7)::integer, p.full_name, p.area)
  returning id into new_id;
  return new_id;
end;
$$;

-- The owner accepts or declines a request. Accepting promises the book to this
-- renter and declines everyone else who asked for it.
create function public.respond_rental(rental_id uuid, accept boolean, reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
begin
  select * into r from public.rentals where id = rental_id for update;
  if not found or r.owner_id <> auth.uid() then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.status <> 'requested' then raise exception 'already_decided' using errcode = '55000'; end if;

  if not accept then
    update public.rentals
    set status = 'declined', decline_reason = left(nullif(trim(reason), ''), 300), decided_at = now()
    where id = r.id;
    return;
  end if;

  perform 1 from public.books where id = r.book_id and is_available for update;
  if not found then raise exception 'not_available' using errcode = '55000'; end if;

  update public.rentals set status = 'accepted', decided_at = now() where id = r.id;
  update public.books set is_available = false where id = r.book_id;
  update public.rentals
  set status = 'declined', decline_reason = 'taken', decided_at = now()
  where book_id = r.book_id and status = 'requested' and id <> r.id;
end;
$$;

-- The renter changes their mind before paying. If the book was promised to them,
-- it becomes available again.
create function public.cancel_rental(rental_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
begin
  select * into r from public.rentals where id = rental_id for update;
  if not found or r.renter_id <> auth.uid() then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.status not in ('requested', 'accepted') then raise exception 'too_late' using errcode = '55000'; end if;
  update public.rentals set status = 'cancelled', decided_at = now() where id = r.id;
  if r.status = 'accepted' then
    update public.books set is_available = true where id = r.book_id;
  end if;
end;
$$;

revoke execute on function public.request_rental(uuid, integer) from public, anon;
revoke execute on function public.respond_rental(uuid, boolean, text) from public, anon;
revoke execute on function public.cancel_rental(uuid) from public, anon;
grant execute on function public.request_rental(uuid, integer) to authenticated;
grant execute on function public.respond_rental(uuid, boolean, text) to authenticated;
grant execute on function public.cancel_rental(uuid) to authenticated;
