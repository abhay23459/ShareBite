# ShareBite

ShareBite helps neighbors discover surplus food, reserve a meal, and share
available portions with their community. The responsive interface uses an
ocean-blue and teal palette.

## Set up Supabase

1. Create a Supabase project and enable email/password authentication.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor.
   It creates the listings and reservations tables, row-level security
   policies, and the atomic reservation function.
3. Copy `.env.example` to `.env.local` and add your project's URL and public
   anon/publishable key:

   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

   Never put a Supabase `service_role` key in a `VITE_` variable or in browser
   code.
4. In Supabase Authentication URL settings, set the local site URL to
   `http://localhost:5173/` and allow `http://localhost:5173/` plus
   `https://abhay23459.github.io/ShareBite/` as redirects.
5. Install and start the app:

   ```sh
   npm install
   npm run dev
   ```

Restart Vite after changing `.env.local`. Without Supabase configuration, the
app shows sample listings, but account creation, reservations, and publishing
are unavailable; it does not simulate or store passwords locally.

For GitHub Pages, configure `FoodBridge/.env.local` with the production
Supabase URL and public anon/publishable key before running `npm run deploy`
from the repository root. Vite embeds these values at build time, so changing
them requires rebuilding and redeploying. Do not use the `service_role` key.

## Features

- Email/password sign-up, sign-in, sign-out, email confirmation, and password
  recovery.
- Dedicated `/signup`, `/login`, `/forgot-password`, and `/reset-password`
  pages.
- Public food discovery with search and category filters.
- Authenticated food listings persisted in Supabase.
- Authenticated pickup requests held for the food sharer to accept or reject;
  rejected requests release the listing for another receiver.
- Database functions prevent double-claiming and claiming your own listing.
- Private NGO registration-document submissions with manual review and an
  owner-dashboard verification indicator.
- Row-level security for listing creation, deletion, and reservation records.
- Responsive layouts for mobile and desktop.

### Reviewing NGO submissions

The NGO verification migration creates a private Storage bucket and a
`public.ngo_verifications` table. To authorize an in-app reviewer, set that
reviewer’s Supabase Auth **app metadata** to `{"role":"admin"}`; do not use
user-editable metadata. Opening the reviewer queue refreshes the session JWT
or the reviewer can use its **Refresh reviewer access** action to apply the
role. Admin status grants access to submitted records and documents. The
reviewer queue is available at `/admin/ngo-verifications`.

Reviewers can inspect and decide submissions from the in-app queue. For
administrative checks, the Supabase SQL Editor can inspect pending submissions:

```sql
select id, organization_name, country, registration_type, registration_number,
       issuing_authority, document_path, submitted_at
from public.ngo_verifications
where status = 'pending'
order by submitted_at;
```

The queue creates a 60-second signed link to each document. Approve only after
reviewing the evidence; otherwise reject the submission. A verified label
means the supplied documents were reviewed; it is not a government
endorsement or a guarantee of current legal standing. Registration documents
should be handled as sensitive data.

Use a configured email provider for production confirmation and recovery
emails. Demo photos and the web font are loaded from external services and
require an internet connection. Configure your hosting provider to serve
`index.html` for the application routes.

## Checks

```sh
npm run lint
npm run build
```
