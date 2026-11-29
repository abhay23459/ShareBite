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

grant select (contact_name, contact_phone, contact_email)
  on public.food_listings to anon, authenticated;
grant insert (contact_name, contact_phone, contact_email)
  on public.food_listings to authenticated;

notify pgrst, 'reload schema';
