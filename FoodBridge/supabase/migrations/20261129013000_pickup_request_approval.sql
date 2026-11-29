alter table public.food_listings
  drop constraint if exists food_listings_status_check;
alter table public.food_listings
  add constraint food_listings_status_check
  check (status in ('available', 'pending', 'reserved'));

alter table public.food_reservations
  add column if not exists request_status text not null default 'accepted',
  add column if not exists decided_at timestamptz;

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

notify pgrst, 'reload schema';
