# Supabase setup

## Database
Every table, access rule and storage bucket is in `migrations/`. Run the files in order in **SQL Editor**.
All of them are safe to run again and none deletes data. New changes go in a new file, never in an old one.

| File | What it makes |
|---|---|
| `20261211000000_campaigns.sql` | Campaigns table |
| `20261212110000_image_assets.sql` | Image ads and their bucket |
| `20261212110100_image_review_versions.sql` | Image versions and approval |
| `20261212113000_brand_kits.sql` | Brand Kit and logos |
| `20261213080000_video_ads.sql` | Video ads and their buckets |
| `20261213080100_usage_limits.sql` | Daily usage counts |
| `20261213120000_security_hardening.sql` | Campaign access rules, size and upload limits, sign-up check |

`npm test` in `adcraft-frontend` runs all of them in a temporary Postgres and checks who can do what.

## Sign-up, in this order
Turning on confirmation before email works would lock out every new user.

1. **Email service:** Authentication > Emails > SMTP Settings. Supabase's own sender only reaches your project team,
   2 emails an hour, so use your own provider (Brevo, Resend, Amazon SES...).
2. **Addresses:** Authentication > URL Configuration. Site URL = your website.
   Redirect URLs = `https://your-site/login` and `https://your-site/reset-password`
   (for development also `http://localhost:5173/login` and `http://localhost:5173/reset-password`).
3. **Confirm email:** Authentication > Sign In / Providers > Email > turn on *Confirm email*.
   On the same page set the minimum password length to 8, with letters and digits.
4. **Sign-up check:** Authentication > Hooks > *Before User Created* > Postgres function > `public.check_new_user`.
   It refuses temporary email addresses and second accounts on the same mailbox (`you+2@gmail.com`).
5. **CAPTCHA** (do both parts together, or nobody can log in):
   create a free Cloudflare Turnstile widget for your domain, then
   put its *site key* in `adcraft-frontend/.env` as `VITE_TURNSTILE_SITE_KEY` and rebuild, and
   put its *secret key* in Authentication > Attack Protection > *Enable CAPTCHA protection*.

Check it: sign up with a new address, open the email, and log in.
