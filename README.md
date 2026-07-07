# CueBracket Live

Live public pool tournament brackets with Supabase realtime.

## Setup
1. Create a Supabase project.
2. Open Supabase SQL Editor and run `supabase_schema.sql`.
3. In Supabase Project Settings > API, copy Project URL and anon public key.
4. Create `.env` from `.env.example` and paste the values.
5. Run locally:
   npm install
   npm run dev
6. Deploy to Vercel and add the same env variables in Vercel Project Settings.

## Links
- Public view: `/#/t/tournament-slug`
- Admin edit: `/#/admin/tournament-slug/admin-key`

Anyone with the public link can watch live. The organizer uses the admin link to enter scores.
