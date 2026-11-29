create or replace function public.get_owner_food_dashboard()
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
    reservation.reserved_at
  from public.food_listings as listing
  left join public.food_reservations as reservation
    on reservation.listing_id = listing.id
  where listing.owner_id = (select auth.uid())
  order by listing.created_at desc, reservation.reserved_at desc;
$$;

revoke all on function public.get_owner_food_dashboard() from public, anon;
grant execute on function public.get_owner_food_dashboard() to authenticated;

notify pgrst, 'reload schema';
