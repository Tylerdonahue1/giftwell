-- Giftwell Week 1. Run this in the Supabase SQL editor.
-- The app uses the service role. RLS is on and there are no anon policies.

create table if not exists public.recipient_profiles (
  id uuid primary key,
  session_id text not null unique,
  saved boolean not null default false,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key,
  public_number text not null unique,
  session_id text not null,
  profile_id uuid references public.recipient_profiles (id),
  host text not null,
  status text not null,
  sku text not null,
  is_digital boolean not null default false,
  item_cents integer not null check (item_cents >= 0),
  shipping_cents integer not null check (shipping_cents >= 0),
  tax_cents integer not null check (tax_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  proof_approved_at timestamptz,
  address_validated_at timestamptz,
  paid_at timestamptz,
  human_approved_at timestamptz,
  submitted_at timestamptz,
  cancel_deadline timestamptz,
  reveal_token text not null unique,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_status_check check (
    status in (
      'draft', 'personalized', 'proof_approved', 'quoted', 'checkout_open',
      'paid', 'awaiting_approval', 'approved', 'submitted', 'in_fulfillment',
      'shipped', 'delivered', 'cancelled', 'refunded'
    )
  ),
  constraint orders_total_check check (total_cents = item_cents + shipping_cents + tax_cents)
);

create index if not exists orders_session_id_idx on public.orders (session_id);
create index if not exists orders_awaiting_approval_idx on public.orders (created_at) where status = 'awaiting_approval';

alter table public.recipient_profiles enable row level security;
alter table public.orders enable row level security;

create or replace function public.order_transition_allowed(from_status text, to_status text)
returns boolean
language sql
immutable
as $$
  select case
    when from_status = to_status then true
    when from_status = 'draft' and to_status in ('personalized', 'cancelled') then true
    when from_status = 'personalized' and to_status in ('proof_approved', 'cancelled') then true
    when from_status = 'proof_approved' and to_status in ('personalized', 'quoted', 'cancelled') then true
    when from_status = 'quoted' and to_status in ('checkout_open', 'personalized', 'cancelled') then true
    when from_status = 'checkout_open' and to_status in ('quoted', 'paid', 'cancelled') then true
    when from_status = 'paid' and to_status in ('awaiting_approval', 'cancelled', 'refunded') then true
    when from_status = 'awaiting_approval' and to_status in ('approved', 'cancelled', 'refunded') then true
    when from_status = 'approved' and to_status in ('submitted', 'cancelled', 'refunded') then true
    when from_status = 'submitted' and to_status in ('in_fulfillment', 'refunded') then true
    when from_status = 'in_fulfillment' and to_status in ('shipped', 'delivered', 'refunded') then true
    when from_status = 'shipped' and to_status in ('delivered', 'refunded') then true
    else false
  end;
$$;

create or replace function public.enforce_order_transition()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and not public.order_transition_allowed(old.status, new.status) then
    raise exception 'illegal order transition % -> %', old.status, new.status;
  end if;

  if new.status in ('checkout_open', 'paid', 'awaiting_approval', 'approved', 'submitted', 'in_fulfillment', 'shipped', 'delivered')
     and new.proof_approved_at is null then
    raise exception 'checkout requires an approved proof';
  end if;

  if new.status in ('submitted', 'in_fulfillment', 'shipped', 'delivered') and new.paid_at is null then
    raise exception 'supplier submit requires payment';
  end if;

  if new.status in ('submitted', 'in_fulfillment', 'shipped', 'delivered') and new.human_approved_at is null then
    raise exception 'supplier submit requires human approval';
  end if;

  if new.status in ('submitted', 'in_fulfillment', 'shipped') and new.is_digital = false and new.address_validated_at is null then
    raise exception 'physical shipment requires a validated address';
  end if;

  return new;
end;
$$;

drop trigger if exists orders_enforce_transition on public.orders;
create trigger orders_enforce_transition
  before insert or update on public.orders
  for each row execute function public.enforce_order_transition();
