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
| `DELIVERY_API_URL` | yes | Delivery company API base URL |
| `DELIVERY_API_TOKEN` | yes | Delivery company API token |
| `TELEGRAM_BOT_TOKEN` | optional | Telegram order notifications |
| `TELEGRAM_CHAT_ID` | optional | Telegram chat for order notifications |
| `GOOGLE_SHEETS_URL` | optional | Google Sheets webhook for orders |
| `NEXT_PUBLIC_SITE_URL` | recommended | Public site URL, used for Open Graph and ad links |
| `NEXT_PUBLIC_META_PIXEL_ID` | optional | Meta Pixel ID. Pixel is off when empty |

3. Run the SQL files in Supabase SQL Editor (in order):
   - `supabase/schema.sql` (base products + settings)
   - `supabase/migration.sql` (optional columns)
   - `supabase/migrations/20261217000001_skinova_store.sql` (categories, offers/packs, orders, order items)

4. Make sure the Storage bucket `product-images` exists and is public.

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

`POST /api/order` saves the order to Supabase (`orders` + `order_items`) and still sends it to Telegram and Google Sheets. It stores UTM / `fbclid` tracking on the order.
