-- One profile per account: the extra details we keep about each person.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 80),
  area text check (area is null or char_length(area) <= 40),
  phone text check (phone is null or phone ~ '^[6-9][0-9]{9}$'),
  language text not null default 'en' check (language in ('en', 'hi')),
  -- Used later for deposit tiers and admin pages. People can't change these themselves.
  is_admin boolean not null default false,
  clean_returns integer not null default 0 check (clean_returns >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Each person can read and edit only their own profile.
create policy "Read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy "Update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Only these columns can be changed by the person; is_admin and clean_returns cannot.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (full_name, area, phone, language) on public.profiles to authenticated;

-- Keep updated_at current.
create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Create the profile automatically when someone signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, language)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 80),
    case when new.raw_user_meta_data ->> 'language' = 'hi' then 'hi' else 'en' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
