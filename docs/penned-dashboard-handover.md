# Penned dashboard: handover

Dashboard: `app.penned.io`. Website: `www.penned.io`. Code: GitHub `Penned-Dashboard/penned`, branch `writer-dashboard`.

## Where things live

- **Hosting:** Vercel
- **Database and logins:** Supabase
- **Payments:** Stripe (live)
- **Emails:** Resend. The app sends them itself, so no Zapier is needed.
- **Domain:** GoDaddy (`app` points at Vercel)

## Putting changes live

1. Changes go to the `writer-dashboard` branch on GitHub.
2. In Vercel, open **Deployments**, pick the newest one, and click **Promote to Production**.
3. Do not push to `main`. It could replace the live app with an old version.

## Running the admin side

**Log in:** go to `app.penned.io/sign-in` with an admin account.

**Add a team member:**
1. They sign up, or you create their account.
2. In Admin, open **People** and set their role. For writers, also set their level (Standard, Signature or Specialist).
3. Writers must be approved before they can see jobs.

**Assign work to a writer:**
1. Account Manager, then **Briefs to check**, then **Accept brief**.
2. Account Manager, then **Orders**, then choose a writer and editor in that row. Admins can do the same from **Orders**, then open the order.

Specialist jobs go to Specialist writers only. Signature jobs go to Signature or Specialist writers.

## Still to finish

**Worth checking first:**
- After the next real top-up, check Stripe shows the webhook as successful and "Recent activity" shows the top-up.
- Check Vercel's production branch setting (it still says `main`).
- Place a test order from a balance, and do one brand-new sign-up, to check they work end to end.

**Not built yet:**
- Saving starred or preferred writers
- Invite emails from the admin area
- "Forgot password"
- Google and Microsoft sign-in (email and password only for now)
