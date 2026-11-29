create table if not exists public.food_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 100),
  business text not null check (char_length(btrim(business)) between 2 and 100),
  location text not null check (char_length(btrim(location)) between 2 and 100),
  servings integer not null check (servings between 1 and 500),
  pickup_at timestamptz not null,
  category text not null check (category in ('Ready meals', 'Bakery', 'Produce')),
  contact_name text not null default 'ShareBite member',
  contact_phone text not null default '',
  contact_email text,
  status text not null default 'available' check (status in ('available', 'reserved')),
  created_at timestamptz not null default now()
);

alter table public.food_listings
  add column if not exists contact_name text,
  add column if not exists contact_phone text,
  add column if not exists contact_email text;

update public.food_listings
set contact_name = coalesce(nullif(btrim(contact_name), ''), 'ShareBite member'),
    contact_phone = coalesce(contact_phone, '');

alter table public.food_listings
  alter column contact_name set default 'ShareBite member',
  alter column contact_name set not null,
  alter column contact_phone set default '',
  alter column contact_phone set not null;

create index if not exists food_listings_created_at_idx
  on public.food_listings (created_at desc);
create index if not exists food_listings_status_idx
  on public.food_listings (status, pickup_at);

create table if not exists public.food_reservations (
  listing_id uuid primary key references public.food_listings(id) on delete cascade,
  reserver_id uuid not null references auth.users(id) on delete cascade,
  reserved_at timestamptz not null default now()
);

alter table public.food_listings enable row level security;
alter table public.food_reservations enable row level security;

drop policy if exists "Anyone can view food listings" on public.food_listings;
create policy "Anyone can view food listings"
  on public.food_listings for select
  to anon, authenticated
  using (true);

drop policy if exists "Members can create their own listings" on public.food_listings;
create policy "Members can create their own listings"
  on public.food_listings for insert
  to authenticated
  with check (
    owner_id = (select auth.uid())
    and status = 'available'
    and pickup_at > now()
  );

drop policy if exists "Owners can remove unreserved listings" on public.food_listings;
create policy "Owners can remove unreserved listings"
  on public.food_listings for delete
  to authenticated
  using (owner_id = (select auth.uid()) and status = 'available');

drop policy if exists "Reservation participants can view reservations" on public.food_reservations;
create policy "Reservation participants can view reservations"
  on public.food_reservations for select
  to authenticated
  using (reserver_id = (select auth.uid()));

revoke all on public.food_listings from anon, authenticated;
grant select (id, title, business, location, servings, pickup_at, category, status, created_at, contact_name, contact_phone, contact_email)
  on public.food_listings to anon, authenticated;
grant insert (owner_id, title, business, location, servings, pickup_at, category, contact_name, contact_phone, contact_email)
  on public.food_listings to authenticated;
grant delete on public.food_listings to authenticated;
revoke all on public.food_reservations from anon, authenticated;
grant select on public.food_reservations to authenticated;

create or replace function public.reserve_food_listing(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '28000', message = 'authentication_required';
  end if;

  update public.food_listings
  set status = 'reserved'
  where id = p_listing_id
    and status = 'available'
    and pickup_at > now()
    and owner_id <> (select auth.uid());

  if not found then
    raise exception using errcode = 'P0001', message = 'listing_unavailable';
  end if;

  insert into public.food_reservations (listing_id, reserver_id)
  values (p_listing_id, (select auth.uid()));
end;
$$;

revoke all on function public.reserve_food_listing(uuid) from public, anon;
grant execute on function public.reserve_food_listing(uuid) to authenticated;
