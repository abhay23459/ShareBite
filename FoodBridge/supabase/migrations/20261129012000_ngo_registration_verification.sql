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

alter table public.ngo_verifications enable row level security;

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
