-- Feature 7: hand-over and return. After the reader has paid, the owner hands the
-- book over (with photos of its condition), and later marks it returned (with new
-- photos). An admin then checks the return, works out the deposit refund and the
-- owner's payout, sends both by UPI and records the references. A clean, on-time
-- return counts towards a lower deposit next time.

-- Where people receive refunds and payouts. Only they and admins can see it.
alter table public.profiles add column upi_id text
  check (upi_id is null or upi_id ~ '^[A-Za-z0-9._-]{2,255}@[A-Za-z][A-Za-z0-9._-]{1,63}$');
grant update (upi_id) on public.profiles to authenticated;

alter table public.rentals
  add column handed_over_at timestamptz,
  add column due_at timestamptz,
  add column returned_at timestamptz,
  -- The owner's report when the book comes back.
  add column return_damaged boolean,
  add column return_note text check (return_note is null or char_length(return_note) <= 300),
  -- The admin's decision: normal wear, minor or major damage, or lost.
  add column grade text check (grade is null or grade in ('normal', 'minor', 'major', 'lost')),
  add column late_days integer check (late_days is null or late_days >= 0),
  add column late_fee integer check (late_fee is null or late_fee >= 0),
  add column damage_charge integer check (damage_charge is null or damage_charge >= 0),
  add column refund_amount integer check (refund_amount is null or refund_amount >= 0),
  add column payout_amount integer check (payout_amount is null or payout_amount >= 0),
  add column settled_at timestamptz,
  add column closed_at timestamptz;

-- Refunds and payouts are paid to someone: the reader or the owner.
alter table public.payments add column payee_id uuid references public.profiles (id) on delete set null;

drop policy "People read their payments" on public.payments;
create policy "People read their payments" on public.payments
  for select to authenticated
  using (
    (select auth.uid()) in (payer_id, payee_id)
    or (select public.is_admin())
    or exists (select 1 from public.rentals r where r.id = rental_id and r.owner_id = (select auth.uid()))
  );

-- Late fee: 2% of MRP for each day late, at least ₹5 a day (pricing model v1).
create function public.late_fee(mrp integer, late_days integer) returns integer
language sql immutable set search_path = '' as $$
  select greatest(late_days, 0) * greatest(round(mrp * 0.02)::integer, 5);
$$;

-- Damage charge by grade: nothing, 15% or 50% of MRP, or the whole deposit if lost.
create function public.damage_charge(mrp integer, deposit integer, grade text) returns integer
language sql immutable set search_path = '' as $$
  select case grade
    when 'minor' then round(mrp * 0.15)::integer
    when 'major' then round(mrp * 0.5)::integer
    when 'lost' then deposit
    else 0 end;
$$;

-- Whole days between the due date and the return, by the calendar in India.
create function public.days_late(due_at timestamptz, returned_at timestamptz) returns integer
language sql immutable set search_path = '' as $$
  select greatest(0, (returned_at at time zone 'Asia/Kolkata')::date - (due_at at time zone 'Asia/Kolkata')::date);
$$;

-- Condition photos at hand-over and at return.
create table public.condition_photos (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals (id) on delete cascade,
  stage text not null check (stage in ('handover', 'return')),
  path text not null unique,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index condition_photos_rental_idx on public.condition_photos (rental_id, stage, created_at);

-- Is the logged-in person the reader, the owner or an admin of this rental?
create function public.can_see_rental(rental_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rentals r
    where r.id = rental_id and (auth.uid() in (r.renter_id, r.owner_id) or public.is_admin())
  );
$$;

-- Can the logged-in person add condition photos to this rental right now? Only the
-- owner, while handing over (paid) or taking back (handed_over).
create function public.can_add_condition_photo(rental_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.rentals r
    where r.id = rental_id and r.owner_id = auth.uid() and r.status in ('paid', 'handed_over')
  );
$$;

-- The rental id at the start of a storage path such as "{rental id}/{photo}.jpg", or null.
create function public.rental_folder(name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
    then split_part(name, '/', 1)::uuid end;
$$;

alter table public.condition_photos enable row level security;
create policy "Rental people see condition photos" on public.condition_photos
  for select to authenticated using ((select public.can_see_rental(rental_id)));
revoke all on public.condition_photos from anon, authenticated;
grant select on public.condition_photos to authenticated;

revoke execute on function public.can_see_rental(uuid) from public, anon;
revoke execute on function public.can_add_condition_photo(uuid) from public, anon;
grant execute on function public.can_see_rental(uuid) to authenticated;
grant execute on function public.can_add_condition_photo(uuid) to authenticated;

-- Condition photos are private: only the reader, the owner and admins can see them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('condition-photos', 'condition-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "Owners upload condition photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'condition-photos' and public.can_add_condition_photo(public.rental_folder(name)));

create policy "Rental people see condition photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'condition-photos' and public.can_see_rental(public.rental_folder(name)));

-- Lets the owner tidy up photos that never got saved with a hand-over or return.
create policy "Owners remove unsaved condition photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'condition-photos'
    and owner_id = (select auth.uid())::text
    and not exists (select 1 from public.condition_photos c where c.path = name)
  );

-- Checks and saves condition photos the owner has just uploaded.
create function public.save_condition_photos(r public.rentals, stage text, photos text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  photo text;
begin
  if coalesce(array_length(photos, 1), 0) not between 1 and 4 then
    raise exception 'photos_needed' using errcode = '22023';
  end if;
  foreach photo in array photos loop
    if public.rental_folder(photo) is distinct from r.id
       or not exists (select 1 from storage.objects o
                      where o.bucket_id = 'condition-photos' and o.name = photo and o.owner_id = auth.uid()::text) then
      raise exception 'bad_photo' using errcode = '22023';
    end if;
    insert into public.condition_photos (rental_id, stage, path, uploaded_by) values (r.id, stage, photo, auth.uid());
  end loop;
end;
$$;
revoke execute on function public.save_condition_photos(public.rentals, text, text[]) from public, anon, authenticated;

-- The owner hands the book over. The rental period starts now.
create function public.hand_over(rental_id uuid, photos text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
begin
  select * into r from public.rentals where id = rental_id for update;
  if not found or r.owner_id <> auth.uid() then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.status <> 'paid' then raise exception 'wrong_step' using errcode = '55000'; end if;
  perform public.save_condition_photos(r, 'handover', photos);
  update public.rentals
  set status = 'handed_over', handed_over_at = now(), due_at = now() + make_interval(days => r.days)
  where id = r.id;
end;
$$;

-- The owner has the book back, and says whether it came back damaged.
create function public.mark_returned(rental_id uuid, photos text[], damaged boolean, note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
begin
  select * into r from public.rentals where id = rental_id for update;
  if not found or r.owner_id <> auth.uid() then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.status <> 'handed_over' then raise exception 'wrong_step' using errcode = '55000'; end if;
  perform public.save_condition_photos(r, 'return', photos);
  update public.rentals
  set status = 'returned', returned_at = now(), return_damaged = coalesce(damaged, false),
      return_note = left(nullif(trim(mark_returned.note), ''), 300),
      late_days = public.days_late(r.due_at, now())
  where id = r.id;
end;
$$;

-- An admin decides how the book came back, and the app works out who gets what:
-- damage and late fees come out of the deposit (never more than the deposit), the
-- reader gets the rest back, and the owner gets their 70% of the fee, the damage
-- charge and 70% of the late fee. A book that never came back is settled as lost.
create function public.settle_rental(rental_id uuid, grade text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
  mrp integer;
  late integer;
  damage integer;
  late_taken integer;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if grade not in ('normal', 'minor', 'major', 'lost') then raise exception 'bad_grade' using errcode = '22023'; end if;
  select * into r from public.rentals where id = rental_id for update;
  if not found then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.settled_at is not null then raise exception 'already_settled' using errcode = '55000'; end if;
  if not (r.status = 'returned' or (r.status = 'handed_over' and grade = 'lost')) then
    raise exception 'wrong_step' using errcode = '55000';
  end if;
  select b.mrp into mrp from public.books b where b.id = r.book_id;

  late := case when grade = 'lost' then 0
               else public.late_fee(mrp, coalesce(r.late_days, public.days_late(r.due_at, now()))) end;
  damage := least(r.deposit, public.damage_charge(mrp, r.deposit, grade));
  late_taken := least(r.deposit - damage, late);

  update public.rentals
  set grade = settle_rental.grade,
      status = 'returned',
      returned_at = coalesce(returned_at, now()),
      late_days = coalesce(late_days, public.days_late(r.due_at, now())),
      late_fee = late_taken,
      damage_charge = damage,
      refund_amount = r.deposit - damage - late_taken,
      payout_amount = r.owner_share + damage + round(late_taken * 0.7)::integer,
      settled_at = now()
  where id = r.id;
  perform public.close_rental_if_paid(r.id);
end;
$$;

-- Closes a settled rental once the refund and the payout have both been sent
-- (or were nothing). A clean, on-time return counts towards a lower deposit, and
-- the book can be rented again unless it was lost.
create function public.close_rental_if_paid(rental_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
begin
  select * into r from public.rentals where id = rental_id for update;
  if r.settled_at is null or r.status = 'closed' then return; end if;
  if r.refund_amount > 0 and not exists (select 1 from public.payments p
      where p.rental_id = r.id and p.kind = 'deposit_refund' and p.status = 'confirmed') then return; end if;
  if r.payout_amount > 0 and not exists (select 1 from public.payments p
      where p.rental_id = r.id and p.kind = 'owner_payout' and p.status = 'confirmed') then return; end if;
  update public.rentals set status = 'closed', closed_at = now() where id = r.id;
  if r.grade = 'normal' and r.late_days = 0 then
    update public.profiles set clean_returns = clean_returns + 1 where id = r.renter_id;
  end if;
  if r.grade <> 'lost' then
    update public.books set is_available = true where id = r.book_id;
  end if;
end;
$$;
revoke execute on function public.close_rental_if_paid(uuid) from public, anon, authenticated;

-- An admin records a refund or payout they have sent by UPI, with its reference.
create function public.record_settlement_payment(rental_id uuid, kind text, reference text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
  ref text := regexp_replace(coalesce(reference, ''), '\s', '', 'g');
  amount integer;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if kind not in ('deposit_refund', 'owner_payout') then raise exception 'bad_kind' using errcode = '22023'; end if;
  if ref !~ '^[0-9]{12}$' then raise exception 'bad_reference' using errcode = '22023'; end if;
  select * into r from public.rentals where id = rental_id for update;
  if not found then raise exception 'rental_not_found' using errcode = 'P0002'; end if;
  if r.settled_at is null or r.status <> 'returned' then raise exception 'wrong_step' using errcode = '55000'; end if;
  amount := case kind when 'deposit_refund' then r.refund_amount else r.payout_amount end;
  if amount <= 0 then raise exception 'nothing_to_pay' using errcode = '55000'; end if;
  if exists (select 1 from public.payments p
             where p.rental_id = r.id and p.kind = record_settlement_payment.kind and p.status <> 'rejected') then
    raise exception 'already_submitted' using errcode = '23505';
  end if;
  if exists (select 1 from public.payments p where p.reference = ref and p.status <> 'rejected') then
    raise exception 'reference_used' using errcode = '23505';
  end if;
  insert into public.payments (rental_id, payer_id, payee_id, kind, amount, reference, status, checked_by, checked_at)
  values (r.id, auth.uid(), case kind when 'deposit_refund' then r.renter_id else r.owner_id end,
          kind, amount, ref, 'confirmed', auth.uid(), now());
  perform public.close_rental_if_paid(r.id);
end;
$$;

revoke execute on function public.late_fee(integer, integer) from public, anon;
revoke execute on function public.damage_charge(integer, integer, text) from public, anon;
revoke execute on function public.days_late(timestamptz, timestamptz) from public, anon;
revoke execute on function public.hand_over(uuid, text[]) from public, anon;
revoke execute on function public.mark_returned(uuid, text[], boolean, text) from public, anon;
revoke execute on function public.settle_rental(uuid, text) from public, anon;
revoke execute on function public.record_settlement_payment(uuid, text, text) from public, anon;
grant execute on function public.late_fee(integer, integer) to authenticated;
grant execute on function public.damage_charge(integer, integer, text) to authenticated;
grant execute on function public.days_late(timestamptz, timestamptz) to authenticated;
grant execute on function public.hand_over(uuid, text[]) to authenticated;
grant execute on function public.mark_returned(uuid, text[], boolean, text) to authenticated;
grant execute on function public.settle_rental(uuid, text) to authenticated;
grant execute on function public.record_settlement_payment(uuid, text, text) to authenticated;
