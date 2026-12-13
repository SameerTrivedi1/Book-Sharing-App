-- Feature 6: paying by UPI. The reader pays the platform's UPI ID in their own UPI
-- app, then types in the 12-digit UPI reference (UTR). An admin checks the bank
-- account and confirms it, which marks the rental as paid. Every payment, and later
-- every refund and owner payout, is kept here as a record.

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals (id) on delete cascade,
  payer_id uuid not null references public.profiles (id) on delete cascade,
  -- Later features add 'deposit_refund' and 'owner_payout'.
  kind text not null default 'rental_payment' check (kind in ('rental_payment', 'deposit_refund', 'owner_payout')),
  amount integer not null check (amount > 0),
  fee_part integer not null default 0 check (fee_part >= 0),
  deposit_part integer not null default 0 check (deposit_part >= 0),
  reference text not null check (reference ~ '^[0-9]{12}$'),
  status text not null default 'submitted' check (status in ('submitted', 'confirmed', 'rejected')),
  note text check (note is null or char_length(note) <= 300),
  checked_by uuid references public.profiles (id) on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_rental_idx on public.payments (rental_id, created_at desc);
create index payments_status_idx on public.payments (status, created_at);
-- A UPI reference can only be used once (unless the admin said it wasn't received).
create unique index payments_reference_once on public.payments (reference) where status <> 'rejected';
-- At most one payment waiting or confirmed per rental.
create unique index payments_one_live_per_rental on public.payments (rental_id, kind) where status <> 'rejected';

create trigger payments_touch_updated_at
  before update on public.payments
  for each row execute function public.touch_updated_at();

alter table public.payments enable row level security;

-- The payer sees their own payments; the book owner sees payments for their rentals; admins see all.
create policy "People read their payments" on public.payments
  for select to authenticated
  using (
    (select auth.uid()) = payer_id
    or (select public.is_admin())
    or exists (select 1 from public.rentals r where r.id = rental_id and r.owner_id = (select auth.uid()))
  );

revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

-- The reader says they've paid, with the UPI reference from their payment app.
create function public.submit_payment(rental_id uuid, reference text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
  ref text := regexp_replace(coalesce(reference, ''), '\s', '', 'g');
  new_id uuid;
begin
  if ref !~ '^[0-9]{12}$' then raise exception 'bad_reference' using errcode = '22023'; end if;
  select * into r from public.rentals where id = rental_id for update;
  if not found or r.renter_id <> auth.uid() then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.status <> 'accepted' then raise exception 'not_payable' using errcode = '55000'; end if;
  if exists (select 1 from public.payments p
             where p.rental_id = r.id and p.kind = 'rental_payment' and p.status <> 'rejected') then
    raise exception 'already_submitted' using errcode = '23505';
  end if;
  if exists (select 1 from public.payments p where p.reference = ref and p.status <> 'rejected') then
    raise exception 'reference_used' using errcode = '23505';
  end if;
  insert into public.payments (rental_id, payer_id, amount, fee_part, deposit_part, reference)
  values (r.id, r.renter_id, r.fee + r.deposit, r.fee, r.deposit, ref)
  returning id into new_id;
  return new_id;
end;
$$;

-- An admin confirms the money arrived (the rental becomes paid), or says it didn't.
create function public.check_payment(payment_id uuid, received boolean, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.payments;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select * into p from public.payments where id = payment_id for update;
  if not found then raise exception 'payment_not_found' using errcode = 'P0002'; end if;
  if p.status <> 'submitted' then raise exception 'already_checked' using errcode = '55000'; end if;
  update public.payments
  set status = case when received then 'confirmed' else 'rejected' end,
      note = left(nullif(trim(check_payment.note), ''), 300),
      checked_by = auth.uid(),
      checked_at = now()
  where id = p.id;
  if received then
    update public.rentals set status = 'paid' where id = p.rental_id and status = 'accepted';
  end if;
end;
$$;

-- Once a reader has paid, they can't cancel on their own any more (refunds go through the admin).
create or replace function public.cancel_rental(rental_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
begin
  select * into r from public.rentals where id = rental_id for update;
  if not found or r.renter_id <> auth.uid() then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.status not in ('requested', 'accepted') then raise exception 'too_late' using errcode = '55000'; end if;
  if exists (select 1 from public.payments p
             where p.rental_id = r.id and p.kind = 'rental_payment' and p.status = 'submitted') then
    raise exception 'payment_waiting' using errcode = '55000';
  end if;
  update public.rentals set status = 'cancelled', decided_at = now() where id = r.id;
  if r.status = 'accepted' then
    update public.books set is_available = true where id = r.book_id;
  end if;
end;
$$;

revoke execute on function public.submit_payment(uuid, text) from public, anon;
revoke execute on function public.check_payment(uuid, boolean, text) from public, anon;
grant execute on function public.submit_payment(uuid, text) to authenticated;
grant execute on function public.check_payment(uuid, boolean, text) to authenticated;
