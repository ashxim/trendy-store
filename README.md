# Skinova Store

E-commerce store for Algeria (cash on delivery, delivery fees per wilaya).

Stack: Next.js (App Router), Supabase (Postgres + Storage), Vercel.

## Setup

1. Install packages: `npm install`
2. Add environment variables in `.env.local` (and on Vercel):

| Variable | Required | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | yes | Supabase project URL (server only) |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Supabase service role key (server only, never public) |
| `ADMIN_TOKEN` | yes | Dashboard login token. Sent as `x-admin-token` header |
| `DELIVERY_API_URL` | yes | Delivery Express (Ecotrack) base URL, e.g. `https://your-store.ecotrack.dz` |
| `DELIVERY_API_TOKEN` | yes | Delivery Express API token (sent as `Authorization: Bearer ...`) |
| `TELEGRAM_BOT_TOKEN` | optional | Telegram bot token (BotFather). Never hardcode it |
| `TELEGRAM_CHAT_ID` | optional | Telegram group chat id (negative number for groups) |
| `TELEGRAM_MESSAGE_THREAD_ID` | optional | Topic/thread id inside a Telegram group |
| `TELEGRAM_ALLOWED_USER_IDS` | optional | Comma list of Telegram user ids allowed to press Confirm/Cancel buttons |
| `TELEGRAM_WEBHOOK_SECRET` | optional | Secret for `/api/telegram/webhook` (needed for inline buttons) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | optional | Store WhatsApp in international digits (default `213554976515` → 0554 97 65 15) |
| `SHIPPING_CARRIER` | optional | Carrier adapter name. Default `manual` |
| `DEFAULT_PARCEL_WEIGHT_KG` | optional | Parcel weight sent to the carrier (default `0.5`) |
| `CARRIER_WEBHOOK_SECRET` | optional | Secret checked by `/api/shipping/webhook` |
| `CRON_SECRET` | optional | Protects the Vercel Cron call to `/api/shipping/sync` |
| `GOOGLE_SHEETS_URL` | optional | Google Sheets webhook for orders |
| `NEXT_PUBLIC_SITE_URL` | recommended | Public site URL, used for Open Graph, ad links, dashboard links in Telegram |
| `NEXT_PUBLIC_META_PIXEL_ID` | optional | Meta Pixel ID. Pixel is off when empty |

3. Run the SQL files in Supabase SQL Editor (in order):
   - `supabase/schema.sql` (base products + settings)
   - `supabase/migration.sql` (optional columns)
   - `supabase/migrations/20261217000001_skinova_store.sql` (categories, offers/packs, orders, order items)
   - `supabase/migrations/20261217000002_stock_and_categories.sql` (stock)
   - `supabase/migrations/20261218000003_security_indexes_rls.sql` (RLS policies, indexes, constraints)
   - `supabase/migrations/20261218000004_lifecycle_shipping_accounting.sql` (new order statuses, cost price, carrier fields, shipping logs, ad spend, expenses)

4. Make sure the Storage bucket `product-images` exists and is public.

## Delivery price (Delivery Express / Ecotrack)

Set these two variables in `.env.local` for local development, and on Vercel under **Project Settings → Environment Variables** for production:

- `DELIVERY_API_URL`: the base URL from your Delivery Express dashboard, for example `https://your-store.ecotrack.dz`. Do not add `/api/v1`.
- `DELIVERY_API_TOKEN`: the API token from your Delivery Express dashboard.

The app calls these Delivery Express endpoints on the server and caches results for 10 minutes:

- `/api/v1/get/wilayas` — wilaya list
- `/api/v1/get/communes?wilaya_id=` — communes
- `/api/v1/get/desks` — stop desks / offices
- `/api/v1/get/fees` — home and stop-desk delivery prices per wilaya

Checkout shows the home / stop-desk price for the selected wilaya. `POST /api/order` also looks up the fee from Delivery Express again and corrects the saved delivery price when the API is available.

## Run

```bash
npm run dev     # local
npm run build   # production build
npm run lint    # lint
```

- Storefront: `/`
- Dashboard: `/admin` (login with `ADMIN_TOKEN`)

## Store routes

- `/` home
- `/shop` all products (filter, search, sort, pagination)
- `/category/[slug]` category page
- `/p/[slug]` product page / ad landing link
- `/offers` all offers and packs
- `/offer/[slug]` pack page / ad landing link
- `/cart`, `/checkout`
- `/order/[id]` order confirmation
- `/about`, `/contact`

## Orders

`POST /api/order` saves the order to Supabase (`orders` + `order_items`) and still sends it to Telegram and Google Sheets. It stores UTM / `fbclid` tracking on the order. Prices and totals are rebuilt on the server from the database; the client price is never trusted. The endpoint is rate-limited (10 orders per 10 minutes per IP).

### Dashboard: filters, Excel export, delete

- Open `/admin` → **📦 الطلبات**.
- Filter by date range, status, wilaya, text (name/phone) and order kind (products / packs).
- **تصدير إلى Excel**: exports the selected rows, or every row matching the current filters when none are selected. The file is `skinova-orders-YYYY-MM-DD.xlsx` and follows the Ecotrack template in `added products/upload_ecotrack_v31 (1).xlsx` (sheet `Sheet1`, same 18 columns, same order and header style).
- After a successful export a button **حذف الطلبات المصدّرة** appears so you can remove exactly the exported rows. Nothing is deleted automatically.
- Delete one row with the trash button, delete the checked rows with **حذف المحدد**, or delete every filtered row with **حذف كل النتائج**. A confirmation dialog states the number of orders. Deletion is a hard delete (the order and its `order_items` rows are removed permanently).

Template columns with no matching store field are left empty: `telephone 2`, `poids (kg)`, `FRAGILE`, `ECHANGE`, `PICK UP`, `RECOUVREMENT`, `STOP DESK`, `Lien map`. Phone numbers are written as text so the leading zero is kept.

### Dashboard: copy an ad link

- Product: **المنتجات** → **نسخ الرابط** copies `https://your-site/p/<slug>`.
- Pack/offer: **العروض والباقات** → **نسخ الرابط** copies `https://your-site/offer/<slug>`.
- Make sure `NEXT_PUBLIC_SITE_URL` is set in production so the links and sitemap use the real domain.

## Phone and WhatsApp (TASK 10)

- One config file: `lib/siteConfig.js`. The display format is `0554 97 65 15`; links use `https://wa.me/213554976515`. Set `NEXT_PUBLIC_WHATSAPP_NUMBER` (international digits, no `+`) to change it later.
- Product and offer pages have a WhatsApp button with a prefilled message (product name + page link). A floating WhatsApp button is shown on all store pages. Contact page, footer and order confirmation show the same phone.

## Delivery carrier, order lifecycle and net profit (TASK 11)

### Connect the carrier

1. Run the SQL migration `20261218000004_lifecycle_shipping_accounting.sql`.
2. Set `DELIVERY_API_URL` and `DELIVERY_API_TOKEN` in `.env.local` and on Vercel. The real Delivery Express (Ecotrack) adapter at `lib/shipping/carriers/ecotrack.js` is then used automatically.
3. **إرسال للشركة** calls `POST /api/v1/create/order` with the order details and saves the returned tracking number. **تحديث الحالة** calls `GET /api/v1/get/tracking/info` for the status history, `GET /api/v1/get/orders/status?trackings=<tracking>&status=all` for the live status, desk fields (`desk_address`, `desk_commune`, `desk_map_link`) and driver (`driver_phone`, activity `driver`), and `GET /api/v1/get/orders?tracking=<tracking>` for `stop_desk`, `driver_name` and fees. **ملصق** downloads the PDF label from `GET /api/v1/get/order/label`.
4. Optional: set `SHIPPING_CARRIER=ecotrack` to force the API adapter, or `SHIPPING_CARRIER=manual` to mark confirmed orders as **جاهز للإرسال** locally without contacting the carrier.
5. Optional: set `CARRIER_WEBHOOK_SECRET` if you use `/api/shipping/webhook`. Vercel Cron (`/api/shipping/sync`) and the **تحديث الحالات** button also refresh statuses.

### Order workflow

Statuses: `new → confirmed → ready_to_ship → shipped → delivered`, plus `cancelled`, `returned`, `failed`. Open **📦 الطلبات**: colored status chips with counts, filters, status history per order, **✅ تأكيد**, **📤 إرسال للشركة** (one or many confirmed orders), per-order results with retry, tracking number/link, refresh status, and label printing. **إرسال للشركة** opens a dialog where you can edit the product text sent to Delivery Express before sending; the default joins product names with ` + `. Orders with a tracking number or carrier reference cannot be sent again; a lock column blocks parallel double-sends. Validation checks phone, wilaya id, commune, address/stopdesk, COD amount, product description and weight.

Carrier statuses are mapped in one place: `lib/shipping/statusMap.js`.

### Read the accounting page

Open `/admin` → **📊 المحاسبة وصافي الربح**. Enter the buying cost (`سعر التكلفة`) on each product first; new orders save a cost snapshot so later cost edits do not rewrite history.

- Pick a date preset: today, yesterday, 7 days, this month, custom range, all time.
- Cards show: delivered revenue, product costs, carrier delivery fees, return/cancel fees, ad spend, other expenses, and **net profit = revenue − product costs − delivery fees − return fees − ad spend − other expenses**.
- Also shown: delivery rate, return rate, average profit per delivered order, orders per status, profit-per-day chart, best products/offers by profit, campaign profitability (`utm_campaign`), and an Excel export.
- Add Meta ad spend (optionally with a campaign name matching `utm_campaign`) and other expenses manually in the same page.
- The **كيف يُحسب كل رقم؟** note lists every formula and assumption in the UI.

Assumptions: revenue is counted on the order creation date from **delivered** orders only; delivery fee uses `carrier_delivery_fee` when present, otherwise the order delivery price; return fees use `carrier_return_fee`; product cost fails back to 0 for orders created before costs were filled.

## Telegram bot and group notifications (TASK 12)

1. Create a bot with BotFather and put the token in `TELEGRAM_BOT_TOKEN`.
2. Add the bot to your group (make it admin for supergroups/channels).
3. Get the group chat id (usually negative, e.g. `-100...`) and set `TELEGRAM_CHAT_ID`. For a topic set `TELEGRAM_MESSAGE_THREAD_ID`.
4. Optional inline buttons: set `TELEGRAM_ALLOWED_USER_IDS` (comma list of your Telegram user ids), `TELEGRAM_WEBHOOK_SECRET`, then register the webhook:
   `https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<site>/api/telegram/webhook&secret_token=<SECRET>`
5. Test with **⚙️ الإعدادات والإشعارات** → **📨 إرسال إشعار اختباري**.

Notifications are sent for: new order (number, customer, phone, wilaya, products + quantities, total, delivery, source/campaign, dashboard link), confirmed, sent to carrier (with tracking), delivered, returned/cancelled, and carrier API errors. All values are HTML-escaped, and Telegram failures are caught so the order is still saved.

The new bot token replaces the old one; the old token was not found in the code or in git history (still confirm it is revoked in BotFather if it was ever exposed).
