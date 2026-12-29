# Injera: build spec for Antigravity

Repo: https://github.com/natty-de/Injera
Stack: Next.js (App Router), TypeScript, Tailwind, Supabase. Deployed as a static export to GitHub Pages under `/Injera`.

## Rules for the agent

1. Do **one phase at a time**. Before coding, list the files you will change and wait for approval. After the phase, report what changed and stop.
2. The site is a static export: **no API routes, server actions or middleware**, and no runtime dynamic routes. Use query strings (`/product?id=...`). Use `assetPath()` for public files.
3. Never edit old migrations. Add new ones in `supabase/migrations/`, and tell me to apply them to the live database. First compare the live schema with the repo and report any differences.
4. Security is enforced in the database (RLS, column grants, functions). Hiding a button is not security.
5. Never put a `service_role` key in the code or repo.
6. Keep the current look and theme system. Every screen must work on a phone, in light and dark mode.
7. Each phase must pass `npm run lint`, `npm test` and `npm run build`.

---

## Phase 1: Lock the database (before real users)

These were reproduced on a local Postgres using the repo's migrations.

**Problems**
- A buyer can create an order with any total, already `paid` and `completed`.
- Order items accept any price and quantity.
- Buyers and sellers can edit order and offer fields they shouldn't (payment status, offer price, offer status).
- A seller can create an offer as already `accepted`.
- A seller can change `seller_name` on a listing to impersonate someone.
- Updating `profiles.full_name` fails with `infinite recursion detected in policy`.

**Fix**
- Function `place_order(items, fulfillment, address, payment_method, note)`. It takes only listing ids and quantities. In one transaction it locks the listings, reads real prices, checks that each is active, in stock, from one seller and region, supports the chosen handover and isn't the buyer's own, requires an address for delivery, creates the order and items, and subtracts stock.
- Function `update_order_status`. Seller: pending → confirmed → ready → completed, or cancel while pending or confirmed. Buyer: cancel while pending. Only the seller marks paid. Cancelling returns the stock once.
- Function `accept_offer`. Only the demand's owner, only if the demand is open and the offer pending. It accepts one, declines the rest and marks the demand fulfilled. Add `decline_offer` for the owner too.
- Revoke direct insert and update on `orders` and `order_items`, and direct update on `demand_offers`.
- New offers must be `pending` and on an open demand.
- Force `seller_name` and `buyer_name` from the database on update as well as insert.
- Fix the profile update policy by removing its self-query (the column grant already blocks role changes).
- All `security definer` functions: `set search_path = ''`, check `auth.uid()` and the role inside, revoke execute from `public` and `anon`, grant to `authenticated`.
- Update the app code to call these functions.

**Done when:** automated tests show every attack above is rejected, and a normal order and offer still work.

## Phase 2: Fix bugs

- Hide "Add to cart" from sellers (the database rejects their orders).
- Show only the handover options every item in that seller's cart supports. Require an address for delivery.
- Cart: cap quantity at stock, refresh prices and availability on opening checkout, clear the cart on sign out.
- Show a real error with a Retry button when loading fails, not an empty list.
- Add confirm dialogs for cancel and delete actions.

## Phase 3: Missing basics

- Forgot password and reset password pages.
- `/product?id=`: large photo, price, stock, description, ingredients, origin, freshness note, handover, shop link, share button.
- `/store?id=`: a public page per seller with banner, hours, pickup and delivery notes, contact and items.
- `/account`: edit name, city, region and contact handle; change password.
- A friendly 404 page.

## Phase 4: Pages for each account type

Navigation changes with the role. Every private page redirects people without access.

**Buyer**
- `/orders`: order history with a status timeline (Pending → Confirmed → Ready → Completed), cancel, and "Order again".
- `/saved`: saved items and followed shops.
- `/my-demands`: own requests and the offers on them, side by side.
- "Become a seller" form that an admin approves.

**Seller**
- `/seller/dashboard`: orders needing action, low stock, sales this week and month, top items. Keep £ and ₩ totals separate.
- `/seller/orders`: filters by status, one-tap next step, buyer's note and address.
- `/seller/offers`: offers sent and their results.
- Onboarding checklist: shop name → contact → first item → publish.
- Duplicate listing, and bulk pause or activate.

**Admin** (role is set only by hand in SQL or by another admin)
- `/admin`: counts of users, listings, orders and open reports.
- `/admin/sellers`: approve applications and give a "Verified" badge.
- `/admin/moderation`: reported listings and demands; hide or restore.
- `/admin/users`: search and suspend. Suspension must be enforced by RLS.
- Action log of who did what and when.

Verification, suspension and role fields must never be writable by the user they belong to.

## Phase 5: Trust and engagement

- Reviews: only for a completed order, one per order, with a seller reply.
- Report button on listings, shops and demands.
- In-app notifications (new order, status change, new offer), created by database triggers.
- One-tap WhatsApp and Telegram links with a prefilled order message. For KakaoTalk, a copy-ID button.
- Later: Telegram bot alerts, using a Supabase Edge Function so the token stays secret.

## Phase 6: Interface upgrades

- Phone bottom bar: Home, Shop, Demands, Cart, Account.
- Loading skeletons, and empty states with a clear next button.
- Search with sorting (newest, price) and city filter. Remember the chosen region.
- Multiple photos per listing, compressed in the browser before upload.
- **Holiday collections:** Enkutatash, Genna, Timkat and Fasika bundles, with an "order by" date.
- **Weekly injera pre-order:** sellers set baking days and limits, buyers reserve a batch.
- **Amharic / English switch.**
- Installable app (PWA).

## Not yet
Card payments. Add them only after Phase 1 is done and real orders are flowing, using a server-side function and verified webhooks.
