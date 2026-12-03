# CampusFix (flat version: all files at the top level)

Every file sits in one folder, so it works even when GitHub's web upload drops folders.

- Report page: `/` (index.html)
- Staff portals: `/admin.html`. Super Admin: **admin / admin123**
- Database setup: run `schema.sql` in Supabase → SQL Editor, then turn off "Confirm email"
  (Authentication → Sign In / Providers → Email).
- Connect Supabase: edit `config.js` and replace `YOUR_SUPABASE_URL` and
  `YOUR_SUPABASE_ANON_KEY` with your project's values. Until then the app runs in demo mode.
