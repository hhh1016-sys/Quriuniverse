create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  date_iso text not null,
  time_slot text not null,
  customer_name text not null,
  phone text not null,
  status text not null default 'confirmed',
  created_at timestamptz not null default now()
);

-- 이전에 user_id가 NOT NULL로 잡혀 있었다면 완화
alter table public.reservations alter column user_id drop not null;
alter table public.reservations add column if not exists status text not null default 'confirmed';

-- 확정된 슬롯만 중복 예약 방지
drop index if exists public.unique_quriox_confirmed_slot;
create unique index unique_quriox_confirmed_slot
  on public.reservations (date_iso, time_slot)
  where status = 'confirmed';

alter table public.reservations enable row level security;

drop policy if exists "quriox_anon_select" on public.reservations;
create policy "quriox_anon_select"
  on public.reservations for select to anon using (true);

drop policy if exists "quriox_anon_insert" on public.reservations;
create policy "quriox_anon_insert"
  on public.reservations for insert to anon
  with check (
    status = 'confirmed'
    and char_length(trim(customer_name)) >= 1
    and char_length(trim(phone)) >= 8
  );

drop policy if exists "quriox_anon_update" on public.reservations;
create policy "quriox_anon_update"
  on public.reservations for update to anon
  using (true)
  with check (status in ('confirmed', 'cancelled'));