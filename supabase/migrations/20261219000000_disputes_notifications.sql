-- Feature 8: notifications and disputes.
-- Notifications: each step of a rental leaves a note for the person who needs to
-- know, shown in the app. Disputes: the reader or owner can report a problem with a
-- rental; an admin answers it and, if the money hasn't gone out yet, can change how
-- the return was graded.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  rental_id uuid references public.rentals (id) on delete cascade,
  kind text not null check (char_length(kind) <= 40),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
create policy "People read their notifications" on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "People mark their notifications read" on public.notifications
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create function public.notify(user_id uuid, rental_id uuid, kind text) returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, rental_id, kind) values (user_id, rental_id, kind);
$$;
revoke execute on function public.notify(uuid, uuid, text) from public, anon, authenticated;

-- Who hears about each rental step.
create function public.rental_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.owner_id, new.id, 'new_request');
    return new;
  end if;
  if new.status is not distinct from old.status then return new; end if;
  case new.status
    when 'accepted' then perform public.notify(new.renter_id, new.id, 'accepted');
    when 'declined' then perform public.notify(new.renter_id, new.id, 'declined');
    when 'cancelled' then perform public.notify(new.owner_id, new.id, 'cancelled');
    when 'paid' then
      perform public.notify(new.renter_id, new.id, 'paid');
      perform public.notify(new.owner_id, new.id, 'hand_over_now');
    when 'handed_over' then perform public.notify(new.renter_id, new.id, 'handed_over');
    when 'returned' then perform public.notify(new.renter_id, new.id, 'returned');
    when 'closed' then
      perform public.notify(new.renter_id, new.id, 'closed');
      perform public.notify(new.owner_id, new.id, 'paid_out');
    else null;
  end case;
  return new;
end;
$$;

create trigger rentals_notify
  after insert or update of status on public.rentals
  for each row execute function public.rental_notifications();

-- A payment the admin couldn't find goes back to the reader.
create function public.payment_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'rental_payment' and new.status = 'rejected' and old.status is distinct from 'rejected' then
    perform public.notify(new.payer_id, new.rental_id, 'payment_rejected');
  end if;
  return new;
end;
$$;

create trigger payments_notify
  after update of status on public.payments
  for each row execute function public.payment_notifications();

-- Disputes.
create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  rental_id uuid not null references public.rentals (id) on delete cascade,
  raised_by uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (char_length(reason) between 10 and 500),
  status text not null default 'open' check (status in ('open', 'resolved')),
  decision text check (decision is null or char_length(decision) <= 500),
  new_grade text check (new_grade is null or new_grade in ('normal', 'minor', 'major', 'lost')),
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index disputes_rental_idx on public.disputes (rental_id, created_at);
create index disputes_open_idx on public.disputes (created_at) where status = 'open';
-- One open problem report per person per rental.
create unique index disputes_one_open on public.disputes (rental_id, raised_by) where status = 'open';

alter table public.disputes enable row level security;
create policy "Rental people read disputes" on public.disputes
  for select to authenticated using ((select public.can_see_rental(rental_id)));
revoke all on public.disputes from anon, authenticated;
grant select on public.disputes to authenticated;

-- The reader or owner reports a problem, once the book has changed hands.
create function public.raise_dispute(rental_id uuid, reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.rentals;
  why text := trim(coalesce(reason, ''));
  new_id uuid;
begin
  select * into r from public.rentals where id = rental_id;
  if not found or auth.uid() not in (r.renter_id, r.owner_id) then
    raise exception 'rental_not_found' using errcode = 'P0002';
  end if;
  if r.status not in ('paid', 'handed_over', 'returned', 'closed') then raise exception 'wrong_step' using errcode = '55000'; end if;
  if char_length(why) < 10 then raise exception 'reason_short' using errcode = '22023'; end if;
  if exists (select 1 from public.disputes d where d.rental_id = r.id and d.raised_by = auth.uid() and d.status = 'open') then
    raise exception 'already_open' using errcode = '23505';
  end if;
  insert into public.disputes (rental_id, raised_by, reason) values (r.id, auth.uid(), left(why, 500)) returning id into new_id;
  return new_id;
end;
$$;

-- An admin answers a problem report. If the return was graded but no money has gone
-- out yet, the admin can grade it again, which works out the amounts afresh.
create function public.resolve_dispute(dispute_id uuid, decision text, new_grade text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  d public.disputes;
  r public.rentals;
begin
  if not public.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  select * into d from public.disputes where id = dispute_id for update;
  if not found then raise exception 'dispute_not_found' using errcode = 'P0002'; end if;
  if d.status <> 'open' then raise exception 'already_resolved' using errcode = '55000'; end if;
  if char_length(trim(coalesce(decision, ''))) < 2 then raise exception 'decision_needed' using errcode = '22023'; end if;

  if new_grade is not null then
    select * into r from public.rentals where id = d.rental_id for update;
    if r.status <> 'returned' or r.settled_at is null
       or exists (select 1 from public.payments p where p.rental_id = r.id
                  and p.kind in ('deposit_refund', 'owner_payout') and p.status = 'confirmed') then
      raise exception 'cannot_regrade' using errcode = '55000';
    end if;
    update public.rentals set settled_at = null where id = r.id;
    perform public.settle_rental(r.id, new_grade);
  end if;

  update public.disputes
  set status = 'resolved', decision = left(trim(resolve_dispute.decision), 500), new_grade = resolve_dispute.new_grade,
      resolved_by = auth.uid(), resolved_at = now()
  where id = d.id;
  perform public.notify(d.raised_by, d.rental_id, 'dispute_resolved');
end;
$$;

revoke execute on function public.raise_dispute(uuid, text) from public, anon;
revoke execute on function public.resolve_dispute(uuid, text, text) from public, anon;
grant execute on function public.raise_dispute(uuid, text) to authenticated;
grant execute on function public.resolve_dispute(uuid, text, text) to authenticated;
