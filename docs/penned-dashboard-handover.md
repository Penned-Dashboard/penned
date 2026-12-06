# Penned dashboard: handover

Last updated: 6 Dec 2026. Repo: `Penned-Dashboard/penned`, branch `writer-dashboard`.

This is the one place for how the dashboard is put together, how to run it, and what is still open. It contains no secrets. Keys live in Vercel, Supabase and Stripe, and this file only names them.

---

## 1. What lives where

| Thing | Where | Notes |
|---|---|---|
| Marketing site | `www.penned.io` (Webflow) | Separate from this repo |
| Dashboard app | `app.penned.io` (Vercel) | This repo. The root, `/about` and `/contact` redirect to log in |
| Database | Supabase | Project ref `skvlfdgnvexoorfgfyrk` |
| Payments | Stripe (live) | Top-ups via Checkout. Webhook credits the wallet |
| Email | Resend | Sent from the app (see section 7) |
| DNS | GoDaddy | `app` CNAME points at Vercel |
| Code | GitHub, `Penned-Dashboard/penned` | Live code is on `writer-dashboard` |

Stack: Next.js (App Router), Tailwind, Supabase (service-role from the server), Stripe, Resend.

Public pages on the app: `/sign-in`, `/sign-up`, `/terms`, `/writer-terms`, `/privacy`. Everything else needs a log-in.

---

## 2. Deploying (read this first)

- Vercel's production branch setting is still `main`, but production is promoted from `writer-dashboard`. **A push to `main` could replace the live app with an old build.** Either merge `writer-dashboard` into `main` or change the production branch in Vercel, and then it behaves normally.
- Pushes to `writer-dashboard` build as **Previews**. To go live: Vercel, then Deployments, pick the newest `writer-dashboard` deployment, then **Promote to Production**.
- `npm run build` runs `next build --webpack`. This is needed because `next.config.ts` has a `webpack()` block that loads the terms `.txt` files. Local `next dev` may need `next dev --webpack` for the terms pages.
- After promoting, check `/sign-in`, `/terms` and `/writer-terms`.

---

## 3. Environment variables

Set in Vercel, Project, Settings, Environment Variables. Production and Preview are separate.

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_APP_URL` | `https://app.penned.io` (Production only) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Supabase access |
| `ADMIN_EMAILS` | Comma-separated emails that are treated as admin |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` | **Live** Stripe keys |
| `STRIPE_WEBHOOK_SECRET` | Signing secret of the `penned-dashboard-live` webhook |
| `STRIPE_BASIC_PRICE_ID`, `STRIPE_PRO_PRICE_ID` | Only needed if Billing plans go on sale. Top-ups do not use them |
| `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_REPLY_TO` | Email sending |
| `EMAIL_MODE`, `EMAIL_ALLOWLIST` | Email safety switches (see section 7) |
| `ADMIN_NOTIFICATION_EMAILS` | Who gets admin alerts |
| `CRON_SECRET` | Protects `/api/cron/tick`. Without it the route refuses everything |
| `PENNED_ALLOW_DEMO` | Leave unset on production. Demo/sample tools stay off |

Supabase: Site URL is `https://app.penned.io`, and `https://app.penned.io/**` is an allowed redirect.

---

## 4. Database (Supabase SQL)

Run in the SQL editor. They are safe to re-run (`if not exists`). Files are in `supabase/`:

1. `schema.sql`, `mvp-upgrade.sql`, `setup-auth-and-writer-p0.sql`, `writer-p0-upgrade.sql`, `writer-tier-and-avatar.sql`: base tables and writer fields
2. `client-terms-and-vat.sql`: terms/VAT columns on profiles
3. `team-roles-and-workflow.sql`: account manager / editor roles, workflow status, preferred writer
4. `security-launch-hardening.sql`: `stripe_webhook_events`, `wallet_ledger`, `client_wallets`, writer approval and terms columns
5. `in-app-notifications.sql`, `notification-log.sql`: notifications

---

## 5. Roles and who can do what

| Role | Home | Can do |
|---|---|---|
| Client | `/client` | Order (single or bulk), review drafts, top up the content budget, billing, settings |
| Writer | `/writer` | Job board, claim/reserve jobs, submit drafts, earnings, payout requests |
| Editor | `/editor` | Edit queue, approve or send back drafts |
| Account Manager | `/account-manager` | Accept briefs, ask clients questions, assign writer and editor |
| Admin | `/admin` | Everything above, plus People, pricing, payouts, refunds |

Rules in code:
- Public sign-up is **client only**. Writers and editors are created by the team.
- A writer with `approval_status = pending` sees no jobs and cannot claim until approved.
- **Specialist** orders can only go to Specialist writers. **Signature** orders to Signature or Specialist. This applies on the job board and when assigning.
- Writers and editors accept the Writer and Editor Terms in Settings.
- Demo tools (role switcher, sample data) are off on Vercel Production.

---

## 6. Running the admin side

**Log in as admin:** `https://app.penned.io/sign-in` with an account whose role is Admin. You land on `/admin`. An email listed in `ADMIN_EMAILS` is promoted to admin.

**Add a team member:**
1. They sign up (or you create the account), then they exist in Supabase.
2. Admin, **People**, find them, set **Role** (and writer tier: Standard, Signature or Specialist), then Save.
3. Writers: also set approval to approved before they see jobs.
4. There is no "send invite email" button yet.

**Order flow (status names in `src/lib/order-workflow.ts`):**
brief check, waiting for writer, being written, with editor, in review, changes requested, waiting for approval, completed.

**Assigning work:**
1. Account Manager, **Briefs to check**, **Accept brief** (starts the delivery clock).
2. Account Manager, **Orders**, pick a writer and editor in the row. Or Admin, **Orders**, open the order, **Writer and editor**.
3. A writer can only be assigned after the brief is accepted. Reassigning keeps the deadline.
4. Open jobs can also be self-claimed by approved writers from the job board.

**Other admin pages:** Clients, Writers, Payouts (approve writer payouts), Pricing and services, Messages, Flags, Settings.

---

## 7. Email and notifications

- Emails are sent from the app through Resend (`src/lib/notifications.ts`, `src/lib/email.ts`). Event emails fire when an action is saved (new client, brief accepted, assigned, drafts, and so on). No Zapier is needed.
- Timed emails (deadline reminders, daily summary at 08:00 UK) come from `/api/cron/tick`. Supabase `pg_cron` calls it every 15 minutes, and Vercel Cron calls it daily as a fallback. Both send `Authorization: Bearer $CRON_SECRET`.
- `EMAIL_MODE` and `EMAIL_ALLOWLIST` limit who can actually receive email while testing. Check them when changing environments.
- Clients can switch order emails off or pick a daily summary. Bulk orders send batch emails, not one per piece.

---

## 8. Money

- Pricing is one shared module: `src/lib/pricing.ts`. Order form, bulk orders, content budget and invoices all use it. UK VAT (20%) is added for UK companies.
- Top-up flow: Client, Content budget, Top up, Stripe Checkout, webhook `POST /api/stripe/webhook` (events `checkout.session.completed`, `customer.subscription.updated`).
- The webhook is idempotent: each Stripe event is stored in `stripe_webhook_events`, and credits write to `wallet_ledger` and `client_wallets`.
- Pre-pay bonus credit: 5% from $5,000, 7.5% from $12,500, 10% from $25,000.

---

## 9. Open items (in priority order)

1. Set Vercel's production branch to match how you deploy (section 2).
2. **Recent activity empty after a top-up.** The balance updated but the ledger row may not be written or read. Check `wallet_ledger` and the activity list on Content budget. Test with the next top-up.
3. Confirm `stripe_webhook_events` exists in Supabase. If it is missing, a repeated Stripe event could credit twice.
4. After the signing-secret roll, confirm the next real top-up shows **200** in Stripe, Webhooks, `penned-dashboard-live`. If it fails, re-paste the secret, redeploy, and use Stripe's Resend on the failed event.
5. The first $10 top-up was a real payment. If it is refunded in Stripe, remove the $10 wallet credit by hand.
6. **Not yet tested end to end:** placing an order from a balance, and a brand-new four-step sign-up including the confirmation email link.
7. Decide whether subscription plans on Billing are on sale (needs live price IDs) and whether to keep Stripe's automatic GBP conversion.

**Nice-to-haves, not built:**
- Saved or starred writers (the star in the UI does not save; `preferred_writer_id` exists but is not written)
- Admin invite emails
- "Forgot password" and a show/hide password control
- Google and Microsoft sign-in (needs OAuth apps; callback `https://skvlfdgnvexoorfgfyrk.supabase.co/auth/v1/callback`; the buttons are not working until then)
- Sign-up step 3 options (rename "AEO" to "AEO and GEO content" and add Rewriting, Custom content, Visa talent articles). Leave step 4 (Typeform) as it is.

---

## 10. Where to look in the code

| Need | File |
|---|---|
| Order statuses and labels | `src/lib/order-workflow.ts` |
| Team lists and assignment | `src/lib/team-data.ts`, `src/app/assign-actions.ts` |
| Orders, marketplace, wallets | `src/lib/orders.ts` |
| Prices, VAT, volume bonus | `src/lib/pricing.ts` |
| Notifications and emails | `src/lib/notifications.ts`, `src/lib/email*.ts` |
| Stripe | `src/app/api/stripe/*` |
| Terms text | `src/content/*.txt`, pages `src/app/terms`, `src/app/writer-terms` |
| Auth and role guards | `src/lib/auth.ts`, `src/proxy.ts` |
| Demo-tool switch | `src/lib/env.ts` (`allowDemoTools`) |
