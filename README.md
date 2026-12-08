# TailorFit – made-to-measure dresses (MVP)

Customer app (iOS + Android) → Supabase backend → Designer web dashboard.
Working title "TailorFit": rename freely.

```
mobile/      Expo React Native app (customer)
dashboard/   React + Vite web app (designer)
supabase/    Database schema + security rules, edge functions (Stripe, 24h photo purge)
shared/      Measurement maths + pricing (single source of truth) + tests
docs/        10-week plan and the 2 cm accuracy test protocol
```

## What is built

| Your requirement | Where |
|---|---|
| 2 photos, MediaPipe finds body points, measurements, editable | `mobile/src/screens/CaptureScreen.tsx`, `components/PoseWebView.tsx`, `shared/measurements.ts`, `ReviewScreen.tsx` |
| Photos deleted after 24h, only measurements kept | `scans` table + `supabase/functions/purge-scans` + `supabase/cron.sql`. Phone copies are deleted right after analysis |
| Catalogue, avatar shaped like her, length/sleeve/fit/fabric, live price | `CatalogueScreen`, `StudioScreen`, `components/Avatar.tsx`, `shared/pricing.ts` |
| Stripe / Apple Pay checkout | `CheckoutScreen` (Stripe PaymentSheet) + `supabase/functions/create-order` + `stripe-webhook` |
| Order reaches you with measurements + design + fabric | `orders` table (snapshots), dashboard Orders page |
| Dashboard: orders, PDF sheet, status, add designs/fabrics | `dashboard/src/pages/Orders.tsx`, `lib/pdf.ts`, `pages/Catalogue.tsx` |
| Not in v1: 3D, AR, marketplace | Not built. The avatar is a 2D drawing |

Security choices worth knowing: the **price is recalculated on the server** (a modified app can't pay less); the designer **never sees photos**; orders stay hidden from you until Stripe confirms payment; each order stores a **snapshot** of design, fabric and measurements, so later catalogue edits never change an existing order.

## Honest status (read this first)

- **Verified here:** the measurement algorithm recovers known girths on synthetic bodies to within ~0.3 cm, and the pricing logic is tested (`node --experimental-strip-types shared/measurements.test.mjs`). The shared code passes strict TypeScript. The WebView script passes a syntax check.
- **Not verified here:** I could not install packages or run a phone/simulator in my workspace, so **the mobile app, dashboard and edge functions have not been compiled or run**. Expect a first-day round of small fixes (version mismatches, typos). Use `npx expo install --fix` after `npm install` to align package versions.
- **The 2 cm target is not proven yet.** Synthetic tests only show the maths is right. Real bodies, clothing, posture and camera distance add error, and an ellipse is only an approximation of a cross-section. Do the test in `docs/ROADMAP.md` (week 3–4) with 20+ real women before you promise it. The `CALIBRATION` constants in `shared/measurements.ts` exist so you can tune bust/waist/hip from that data. Until it passes, keep the "check your measurements" step prominent (it is).

## Setup (about half a day)

### 1. Supabase
1. Create a project at supabase.com. Install the CLI, then in this folder: `supabase link --project-ref <ref>` and `supabase db push`.
2. Auth → turn on Email. (For testing, disable "Confirm email".)
3. Make yourself the designer: sign up in the app (or dashboard), then in the SQL editor:
   `update public.profiles set role='designer' where id = (select id from auth.users where email='YOU@EMAIL');`
4. Secrets (replace values):
   ```
   supabase secrets set STRIPE_SECRET_KEY=sk_... STRIPE_PUBLISHABLE_KEY=pk_... STRIPE_WEBHOOK_SECRET=whsec_... CRON_SECRET=<long random> CURRENCY=usd
   ```
5. `./scripts/sync-shared.sh` then `supabase functions deploy create-order stripe-webhook purge-scans`
6. Stripe dashboard → Webhooks → endpoint `https://<ref>.supabase.co/functions/v1/stripe-webhook`, events `payment_intent.succeeded`, `payment_intent.payment_failed`. Paste its signing secret into `STRIPE_WEBHOOK_SECRET`.
7. SQL editor: run `supabase/cron.sql` (fill in project ref and the same CRON_SECRET). This is what deletes photos.

### 2. Designer dashboard
```
cd dashboard && cp .env.example .env   # fill in URL + anon key
npm install && npm run dev             # deploy later with: npm run build (Netlify/Vercel/Cloudflare Pages)
```
Sign in with your designer account. Add your real designs and fabrics under "Designs & fabrics" (the 4 seed designs are placeholders).

### 3. Mobile app
```
cd mobile && cp .env.example .env      # URL, anon key
# also add: EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_...   EXPO_PUBLIC_MERCHANT_COUNTRY=<your Stripe account country, e.g. US>
npm install && npx expo install --fix
npx expo prebuild
npx expo run:ios      # or run:android
```
Stripe PaymentSheet needs a development build, **not Expo Go**. Change the bundle id / package name and the Apple merchant id (`merchant.com.yourstudio.tailorfit`) in `app.json` and `App.tsx` to yours. Apple Pay needs the merchant id created in your Apple Developer account and the certificate added in Stripe.

## Things you must decide or check

1. **Stripe availability.** Stripe only onboards businesses in supported countries, and Nigeria is not one of the standard ones. If your business is registered in Nigeria, confirm Stripe works for you first. If not, the payment code is isolated in `create-order`, `stripe-webhook` and `CheckoutScreen`, and swapping to Paystack/Flutterwave is roughly 2–3 days.
2. **Currency and prices.** Default is USD (`CURRENCY` secret). Prices display via `formatMoney` and are set in the dashboard.
3. **Returns policy.** Checkout states custom orders can't be returned for size. Change the wording to your policy.
4. **Photo privacy wording.** Photos are analysed on the phone, uploaded to a private folder, and deleted within 24h15m. Put this in your privacy policy; body images are sensitive personal data in many countries (e.g. Nigeria's NDPA, GDPR).
5. **MediaPipe is loaded from a CDN** on first scan (about 30 MB, then cached). Before launch, bundle the model and WASM into the app so scans work offline and don't depend on a third party being up.

## Known limits of this MVP
- Bicep/arm width is not measured, so "fitted sleeve" is a style choice, not a fitted measurement. Add a bicep field in v1.1.
- The avatar is front-view 2D and illustrative.
- Designer gets new orders in the dashboard live; there is no email/WhatsApp alert yet (easy add: a Supabase database webhook on `orders` → email).
- No refunds UI: refund from the Stripe dashboard.
