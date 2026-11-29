alter table public.food_reservations
  add column if not exists receiver_name text,
  add column if not exists receiver_phone text,
  add column if not exists receiver_email text;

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

alter table public.food_reservations enable row level security;

drop policy if exists "Reservation participants can view reservations"
  on public.food_reservations;
drop policy if exists "Reservation participants and listing owners can view reservations"
  on public.food_reservations;
drop policy if exists "Listing owners can view reservation contacts"
  on public.food_reservations;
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

revoke all on public.food_reservations from anon, authenticated;
grant select on public.food_reservations to authenticated;
grant select (owner_id) on public.food_listings to authenticated;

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
  set status = 'reserved'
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
    receiver_email
  )
  values (
    p_listing_id,
    (select auth.uid()),
    btrim(p_receiver_name),
    btrim(p_receiver_phone),
    nullif(btrim(p_receiver_email), '')
  );
end;
$$;

revoke all on function public.reserve_food_listing(uuid, text, text, text)
  from public, anon;
grant execute on function public.reserve_food_listing(uuid, text, text, text)
  to authenticated;

notify pgrst, 'reload schema';
