-- Run this once in the Supabase SQL editor (Dashboard > SQL Editor > New query)
-- It creates the tables used by the products dashboard and the storefront.
-- Idempotent: safe to run even if the products table already exists.

create table if not exists public.products (
  id            text primary key,
  name          text not null,
  short         text,
  tagline       text,
  price         integer not null default 0,       -- selling price (used in orders)
  regular_price integer,                          -- regular price before discount (optional)
  old_price     integer,                          -- optional "was" price for display
  image         text,
  images        jsonb not null default '[]'::jsonb,
  badge         text,
  featured      boolean not null default false,
  offer_active  boolean not null default false,   -- enable/disable the offer
  offer_start   date,                             -- optional offer start date
  offer_end     date,                             -- optional offer end date
  offer_badge   text,                             -- optional custom badge (auto "-XX%" if empty)
  active        boolean not null default true,    -- enable/disable product on the storefront
  rating        numeric not null default 5,
  reviews       text,
  benefits      jsonb not null default '[]'::jsonb,
  sort_order    integer not null default 0,
  sell_by_unit  boolean not null default false,
  unit_price    integer,
  created_at    timestamptz not null default now()
);

-- A Special Offer is not a row and not a column of its own: it is the discount
-- configured on the product above. The product is on offer when regular_price
-- (or old_price) is above price, and it is VISIBLE when offer_active is true,
-- the product is active, and today falls inside the optional offer_start /
-- offer_end window. The storefront renders that directly from /api/products, and
-- /api/offers is the dashboard's view of these same columns, so the two can
-- never disagree.

-- Hero / store settings (key -> jsonb value)
create table if not exists public.settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- All access goes through the server API with the service-role key,
-- so row level security can stay enabled with no extra policies.
alter table public.products enable row level security;
alter table public.settings enable row level security;
