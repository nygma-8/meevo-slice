-- Smallest viable schema for the E2E slice.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles: insert self"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "profiles: update self"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create table public.hangouts (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint hangouts_duration check (ends_at > starts_at)
);

alter table public.hangouts enable row level security;

create policy "hangouts: read"
  on public.hangouts for select
  to authenticated
  using (true);

create policy "hangouts: insert as self"
  on public.hangouts for insert
  to authenticated
  with check (auth.uid() = host_id);

create policy "hangouts: host update"
  on public.hangouts for update
  to authenticated
  using (auth.uid() = host_id)
  with check (auth.uid() = host_id);

create table public.hangout_participants (
  hangout_id uuid not null references public.hangouts(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  primary key (hangout_id, user_id)
);

alter table public.hangout_participants enable row level security;

create policy "hangout_participants: read"
  on public.hangout_participants for select
  to authenticated
  using (true);

create policy "hangout_participants: insert self"
  on public.hangout_participants for insert
  to authenticated
  with check (auth.uid() = user_id);

create table public.hangout_messages (
  id uuid primary key default gen_random_uuid(),
  hangout_id uuid not null references public.hangouts(id) on delete cascade,
  sender_id uuid not null references auth.users(id),
  content text not null,
  created_at timestamptz not null default now()
);

alter table public.hangout_messages enable row level security;

create policy "hangout_messages: participant read"
  on public.hangout_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.hangouts h
      where h.id = hangout_messages.hangout_id
        and h.host_id = auth.uid()
    )
    or
    exists (
      select 1 from public.hangout_participants p
      where p.hangout_id = hangout_messages.hangout_id
        and p.user_id = auth.uid()
    )
  );

create policy "hangout_messages: sender write"
  on public.hangout_messages for insert
  to authenticated
  with check (auth.uid() = sender_id);