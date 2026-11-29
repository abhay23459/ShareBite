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
  status text not null default 'available' check (status in ('available', 'pending', 'reserved')),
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

alter table public.food_listings
  drop constraint if exists food_listings_status_check;
alter table public.food_listings
  add constraint food_listings_status_check
  check (status in ('available', 'pending', 'reserved'));

create index if not exists food_listings_created_at_idx
  on public.food_listings (created_at desc);
create index if not exists food_listings_status_idx
  on public.food_listings (status, pickup_at);

create table if not exists public.food_reservations (
  listing_id uuid primary key references public.food_listings(id) on delete cascade,
  reserver_id uuid not null references auth.users(id) on delete cascade,
  receiver_name text not null default 'ShareBite member',
  receiver_phone text not null default '',
  receiver_email text,
  request_status text not null default 'accepted'
    check (request_status in ('pending', 'accepted', 'rejected')),
  decided_at timestamptz,
  reserved_at timestamptz not null default now()
);

alter table public.food_reservations
  add column if not exists receiver_name text,
  add column if not exists receiver_phone text,
  add column if not exists receiver_email text,
  add column if not exists request_status text not null default 'accepted',
  add column if not exists decided_at timestamptz;

update public.food_reservations
set receiver_name = coalesce(nullif(btrim(receiver_name), ''), 'ShareBite member'),
    receiver_phone = coalesce(receiver_phone, '')
where receiver_name is null
   or btrim(receiver_name) = ''
   or receiver_phone is null;

alter table public.food_reservations
  alter column receiver_name set default 'ShareBite member',
  alter column receiver_name set not null,
  alter column receiver_phone set default '',
  alter column receiver_phone set not null;

update public.food_reservations
set decided_at = reserved_at
where request_status in ('accepted', 'rejected')
  and decided_at is null;

alter table public.food_reservations
  drop constraint if exists food_reservations_request_status_check,
  drop constraint if exists food_reservations_decision_timestamp_check;
alter table public.food_reservations
  add constraint food_reservations_request_status_check
    check (request_status in ('pending', 'accepted', 'rejected')),
  add constraint food_reservations_decision_timestamp_check
    check (
      (request_status = 'pending' and decided_at is null)
      or (request_status in ('accepted', 'rejected') and decided_at is not null)
    );

create table if not exists public.ngo_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  organization_name text not null check (char_length(btrim(organization_name)) between 2 and 150),
  country text not null check (char_length(btrim(country)) between 2 and 80),
  registration_type text not null check (char_length(btrim(registration_type)) between 2 and 100),
  registration_number text not null check (char_length(btrim(registration_number)) between 1 and 120),
  issuing_authority text not null check (char_length(btrim(issuing_authority)) between 2 and 150),
  document_path text not null,
  status text not null default 'pending' check (status in ('pending', 'verified', 'rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (
    (status = 'pending' and reviewed_at is null)
    or (status in ('verified', 'rejected') and reviewed_at is not null)
  )
);

create unique index if not exists ngo_verifications_one_pending_per_user_idx
  on public.ngo_verifications (user_id)
  where status = 'pending';
create unique index if not exists ngo_verifications_one_verified_per_user_idx
  on public.ngo_verifications (user_id)
  where status = 'verified';
create index if not exists ngo_verifications_submitted_at_idx
  on public.ngo_verifications (submitted_at desc);

alter table public.food_listings enable row level security;
alter table public.food_reservations enable row level security;
alter table public.ngo_verifications enable row level security;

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
drop policy if exists "Reservation participants and listing owners can view reservations" on public.food_reservations;
drop policy if exists "Listing owners can view reservation contacts" on public.food_reservations;
create policy "Listing owners can view reservation contacts"
  on public.food_reservations for select
  to authenticated
  using (
    exists (
      select 1
      from public.food_listings as listing
      where listing.id = food_reservations.listing_id
        and listing.owner_id = (select auth.uid())
    )
  );

revoke all on public.food_listings from anon, authenticated;
grant select (id, title, business, location, servings, pickup_at, category, status, created_at, contact_name, contact_phone, contact_email)
  on public.food_listings to anon, authenticated;
grant select (owner_id) on public.food_listings to authenticated;
grant insert (owner_id, title, business, location, servings, pickup_at, category, contact_name, contact_phone, contact_email)
  on public.food_listings to authenticated;
grant delete on public.food_listings to authenticated;
revoke all on public.food_reservations from anon, authenticated;
grant select on public.food_reservations to authenticated;

drop policy if exists "Users and reviewers can read NGO verification records"
  on public.ngo_verifications;
create policy "Users and reviewers can read NGO verification records"
  on public.ngo_verifications for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Users can submit their own NGO documents"
  on public.ngo_verifications;
create policy "Users can submit their own NGO documents"
  on public.ngo_verifications for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending'
    and reviewed_at is null
    and split_part(document_path, '/', 1) = (select auth.uid())::text
  );

drop policy if exists "Reviewers can decide NGO verification submissions"
  on public.ngo_verifications;
create policy "Reviewers can decide NGO verification submissions"
  on public.ngo_verifications for update
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

revoke all on public.ngo_verifications from anon, authenticated;
grant select (
  id,
  user_id,
  organization_name,
  country,
  registration_type,
  registration_number,
  issuing_authority,
  document_path,
  status,
  submitted_at,
  reviewed_at
) on public.ngo_verifications to authenticated;
grant insert (
  user_id,
  organization_name,
  country,
  registration_type,
  registration_number,
  issuing_authority,
  document_path
) on public.ngo_verifications to authenticated;
grant update (status, reviewed_at) on public.ngo_verifications to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ngo-verification-documents',
  'ngo-verification-documents',
  false,
  10485760,
  array['application/pdf', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can upload their own NGO verification documents"
  on storage.objects;
create policy "Users can upload their own NGO verification documents"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'ngo-verification-documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users and reviewers can read NGO verification documents"
  on storage.objects;
create policy "Users and reviewers can read NGO verification documents"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'ngo-verification-documents'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    )
  );

drop function if exists public.reserve_food_listing(uuid);

create or replace function public.reserve_food_listing(
  p_listing_id uuid,
  p_receiver_name text,
  p_receiver_phone text,
  p_receiver_email text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '28000', message = 'authentication_required';
  end if;

  if p_receiver_name is null
    or char_length(btrim(p_receiver_name)) not between 1 and 80
    or p_receiver_phone is null
    or p_receiver_phone !~ '^[+0-9][0-9 ()-]{6,19}$'
    or (p_receiver_email is not null and char_length(p_receiver_email) > 254)
  then
    raise exception using errcode = '22023', message = 'invalid_receiver_contact';
  end if;

  update public.food_listings
  set status = 'pending'
  where id = p_listing_id
    and status = 'available'
    and pickup_at > now()
    and owner_id <> (select auth.uid());

  if not found then
    raise exception using errcode = 'P0001', message = 'listing_unavailable';
  end if;

  insert into public.food_reservations (
    listing_id,
    reserver_id,
    receiver_name,
    receiver_phone,
    receiver_email,
    request_status,
    decided_at,
    reserved_at
  )
  values (
    p_listing_id,
    (select auth.uid()),
    btrim(p_receiver_name),
    btrim(p_receiver_phone),
    nullif(btrim(p_receiver_email), ''),
    'pending',
    null,
    now()
  )
  on conflict (listing_id) do update
  set reserver_id = excluded.reserver_id,
      receiver_name = excluded.receiver_name,
      receiver_phone = excluded.receiver_phone,
      receiver_email = excluded.receiver_email,
      request_status = 'pending',
      decided_at = null,
      reserved_at = excluded.reserved_at
  where public.food_reservations.request_status = 'rejected';

  if not found then
    raise exception using errcode = 'P0001', message = 'listing_unavailable';
  end if;
end;
$$;

revoke all on function public.reserve_food_listing(uuid, text, text, text) from public, anon;
grant execute on function public.reserve_food_listing(uuid, text, text, text) to authenticated;

create or replace function public.decide_food_reservation(
  p_listing_id uuid,
  p_decision text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_listing_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception using errcode = '28000', message = 'authentication_required';
  end if;

  if p_decision is null or p_decision not in ('accepted', 'rejected') then
    raise exception using errcode = '22023', message = 'invalid_reservation_decision';
  end if;

  select listing.id
  into v_listing_id
  from public.food_listings as listing
  join public.food_reservations as reservation
    on reservation.listing_id = listing.id
  where listing.id = p_listing_id
    and listing.owner_id = (select auth.uid())
    and listing.status = 'pending'
    and reservation.request_status = 'pending'
  for update of listing, reservation;

  if not found then
    raise exception using errcode = 'P0001', message = 'reservation_not_pending';
  end if;

  update public.food_reservations
  set request_status = p_decision,
      decided_at = now()
  where listing_id = v_listing_id
    and request_status = 'pending';

  update public.food_listings
  set status = case when p_decision = 'accepted' then 'reserved' else 'available' end
  where id = v_listing_id
    and owner_id = (select auth.uid())
    and status = 'pending';
end;
$$;

revoke all on function public.decide_food_reservation(uuid, text) from public, anon;
grant execute on function public.decide_food_reservation(uuid, text) to authenticated;

drop function if exists public.get_owner_food_dashboard();

create function public.get_owner_food_dashboard()
returns table (
  listing_id uuid,
  title text,
  business text,
  location text,
  servings integer,
  pickup_at timestamptz,
  status text,
  receiver_name text,
  receiver_phone text,
  receiver_email text,
  receiver_organization_name text,
  receiver_organization_verified boolean,
  reservation_status text,
  reservation_decided_at timestamptz,
  reserved_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select
    listing.id,
    listing.title,
    listing.business,
    listing.location,
    listing.servings,
    listing.pickup_at,
    listing.status,
    reservation.receiver_name,
    reservation.receiver_phone,
    reservation.receiver_email,
    verification.organization_name,
    verification.id is not null,
    reservation.request_status,
    reservation.decided_at,
    reservation.reserved_at
  from public.food_listings as listing
  left join public.food_reservations as reservation
    on reservation.listing_id = listing.id
  left join public.ngo_verifications as verification
    on verification.user_id = reservation.reserver_id
    and verification.status = 'verified'
  where listing.owner_id = (select auth.uid())
  order by listing.created_at desc, reservation.reserved_at desc;
$$;

revoke all on function public.get_owner_food_dashboard() from public, anon;
grant execute on function public.get_owner_food_dashboard() to authenticated;
