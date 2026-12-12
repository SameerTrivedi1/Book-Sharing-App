# Setting up Supabase (about 10 minutes)

Supabase is the app's filing cabinet: it keeps the accounts, profiles and, later, the books.
The free plan is enough for building and testing.

## 1. Create the account and project
1. Go to https://supabase.com and click **Start your project**. Signing in with GitHub is easiest.
2. Supabase first asks you to **create an organization** (a folder that holds your projects).
   Name it anything (for example "BookShare Kanpur"), choose **Personal** and the **Free** plan, then click **Create organization**.
3. Click **New project** and fill in:
   - **Name:** `bookshare-kanpur` (anything works)
   - **Database password:** click **Generate a password**, then save it somewhere safe (a password manager or a note only you can see). You won't need to send it to anyone.
   - **Region:** **South Asia (Mumbai)**, the closest to Kanpur, so the app feels fast.
   - **Plan:** Free.
4. Click **Create new project** and wait a minute or two while it sets up.

## 2. Create the profiles table
1. In the left menu, open **SQL Editor** and click **New query**.
2. Open this file on GitHub, click **Raw**, and copy everything:
   `supabase/migrations/20261212000000_profiles.sql`
3. Paste it into the editor and click **Run**. You should see "Success. No rows returned".
   Do the same, in order, for every other file in `supabase/migrations/` (the oldest date first).
4. Check: **Table Editor** now shows a table called `profiles`.

## 3. Tell Supabase where the app lives
1. Open **Authentication → URL Configuration**.
2. Leave **Site URL** as it is for now. We'll change it when the app goes online (Vercel step).

## 4. Send Claude two values (safe to share)
Open **Project Settings → API Keys** (and **Data API** for the URL) and copy:
- **Project URL**, which looks like `https://abcdefgh.supabase.co`
- **Publishable key**, which starts with `sb_publishable_`

These two are meant to be public; they end up in the website anyway.

**Never share** the **secret key** (starts with `sb_secret_`), the old **service_role** key, or the **database password**.

## Good to know
- **Confirmation emails:** new accounts must click a link in an email before they can log in. That's on by default and we'll keep it.
- **Email limit:** Supabase's built-in email sender only sends a few emails an hour. That's fine for testing; before launch we'll connect a free email service (such as Resend).
- **Pausing:** free projects pause after a week with nobody using them. Click **Restore** in the dashboard to wake one up.
- **Google login** is a later, optional step. The button stays hidden until it's set up.

## 5. Email templates (so email links work on any phone or app)
Our emails link to a page on our own site that works in any browser. Supabase's default emails don't, so replace two of them:

1. Open **Authentication → Emails** (in the left menu), on the **Templates** tab.
2. Choose **Confirm signup**:
   - **Subject:** `Confirm your BookShare Kanpur account / अपने खाते की पुष्टि करें`
   - **Body:** delete what's there, paste everything from `supabase/templates/confirm-signup.html`, and click **Save**.
3. Choose **Reset password**:
   - **Subject:** `Reset your BookShare Kanpur password / पासवर्ड बदलें`
   - **Body:** paste everything from `supabase/templates/reset-password.html`, and click **Save**.

These links use the **Site URL** from step 3, so set that first.
