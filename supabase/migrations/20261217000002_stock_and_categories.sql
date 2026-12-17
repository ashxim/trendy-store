-- Phase 2: optional stock tracking on products.
-- Safe to re-run. null / negative stock means "not tracked" (always available).

alter table public.products add column if not exists stock integer;

create index if not exists categories_slug_idx on public.categories (slug);
