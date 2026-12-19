-- Skinova — customer WhatsApp delivery notifications.
-- Safe to re-run. Run in Supabase Dashboard > SQL Editor.

-- ============================================================
-- 1) Delivery details + consent saved on each order
-- ============================================================
alter table public.orders add column if not exists delivery_type text;
alter table public.orders add column if not exists office_code text;
alter table public.orders add column if not exists office_name text;
alter table public.orders add column if not exists office_address text;
alter table public.orders add column if not exists office_maps_url text;
alter table public.orders add column if not exists driver_name text;
alter table public.orders add column if not exists driver_phone text;
alter table public.orders add column if not exists whatsapp_opt_in boolean not null default false;

-- Fill delivery_type for existing orders. New orders save it from checkout.
update public.orders
set delivery_type = case when delivery_method = 'stopdesk' then 'office' else 'home' end
where delivery_type is null or delivery_type = '';

-- ============================================================
-- 2) Customer notification history
-- ============================================================
create table if not exists public.customer_notifications (
  id                  uuid primary key default gen_random_uuid(),
  order_id            uuid not null references public.orders(id) on delete cascade,
  channel             text not null default 'whatsapp',
  template_key        text not null,
  status              text not null default 'pending'
                      check (status in ('pending', 'sent', 'failed', 'skipped')),
  error               text,
  sent_at             timestamptz,
  message_text        text,
  provider            text,
  provider_message_id text,
  dedupe_key          text,
  metadata            jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create unique index if not exists customer_notifications_dedupe_idx
  on public.customer_notifications (dedupe_key)
  where dedupe_key is not null;
create index if not exists customer_notifications_order_idx
  on public.customer_notifications (order_id, created_at desc);
create index if not exists customer_notifications_status_idx
  on public.customer_notifications (status, created_at desc);
create index if not exists customer_notifications_provider_msg_idx
  on public.customer_notifications (provider_message_id);

-- ============================================================
-- 3) RLS: server API only (service-role key). No public policies.
-- ============================================================
alter table public.customer_notifications enable row level security;
