# Putting the app online with Vercel (about 10 minutes)

Vercel takes the code from GitHub and turns it into a real website you can open on your phone.
Every time Claude saves new code to GitHub, Vercel updates the site by itself.
The free **Hobby** plan is fine while we build and test.

## 1. Create the account
1. Go to https://vercel.com/signup.
2. Choose **Hobby** and enter your name.
3. Click **Continue with GitHub** and log in with the GitHub account that owns `Book-Sharing-App`.

## 2. Import the project
1. On the dashboard, click **Add New… → Project**.
2. Find **Book-Sharing-App** and click **Import**.
   If it's not in the list, click **Adjust GitHub App Permissions** and give Vercel access to that repository.
3. Vercel spots that it's a Next.js app. Leave the build settings as they are.
4. Open **Environment Variables** and add these four, one at a time (name on the left, value on the right):

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://yxjcmpqrwkwobqpfnfww.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | your publishable key (starts with `sb_publishable_`) |
| `NEXT_PUBLIC_SITE_URL` | leave as `https://example.com` for now; we fix it in step 3 |
| `NEXT_PUBLIC_GOOGLE_LOGIN` | `false` |

5. Click **Deploy** and wait 1 to 2 minutes until you see the confetti.

## 3. Tell the app and Supabase its web address
1. Vercel shows your site's address, something like `https://book-sharing-app-abc.vercel.app`. Copy it (no slash at the end).
2. In Vercel: **Settings → Environment Variables**, edit `NEXT_PUBLIC_SITE_URL` and paste the address.
   Then go to **Deployments**, click the **⋯** on the top one, and choose **Redeploy**.
3. In Supabase: **Authentication → URL Configuration**:
   - **Site URL:** paste the address.
   - **Redirect URLs:** click **Add URL** and add the address followed by `/**`,
     for example `https://book-sharing-app-abc.vercel.app/**`.
   - Click **Save**.

## 4. Try it
Open the address on your phone. Sign up with your real email, click the confirmation link in the email, and fill in your profile.
Then send Claude the address.

## Add your UPI ID (Feature 6, payments)
Readers pay the platform by UPI. Until this is set, the pay page says payments aren't switched on yet.
1. In Vercel, open the project, then **Settings → Environment Variables**.
2. Add `UPI_ID` with your UPI ID (for example `yourname@okaxis`).
3. Add `UPI_NAME` with the name readers should see (for example `BookShare Kanpur`).
4. Save, then open **Deployments**, click **⋯** on the top (newest) deployment and choose **Redeploy**, so the site picks up the new settings.
