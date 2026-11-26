
-- =====================================================
-- MEEVO: HANGOUT LIFECYCLE & MESSAGE SECURITY
-- =====================================================


-- 1. Add a cancellation column

alter table public.hangouts
add column if not exists cancelled_at timestamptz;


-- =====================================================
-- 2. REWRITE MESSAGE READ RLS POLICY
-- =====================================================

drop policy if exists "hangout_messages: participant read"
on public.hangout_messages;

create policy "hangout_messages: participant read"
on public.hangout_messages
for select
to authenticated
using (

  -- Hangout must not be cancelled
  not exists (
    select 1
    from public.hangouts h
    where h.id = hangout_messages.hangout_id
      and h.cancelled_at is not null
  )

  and

  -- Hangout must be within the 7-day window
  (
    exists (
      select 1
      from public.hangouts h
      where h.id = hangout_messages.hangout_id
        and h.ends_at > now()
    )
    or
    exists (
      select 1
      from public.hangouts h
      where h.id = hangout_messages.hangout_id
        and h.ends_at <= now()
        and h.ends_at > now() - interval '7 days'
    )
  )

  and

  -- Actor must be host or participant
  (
    exists (
      select 1
      from public.hangouts h
      where h.id = hangout_messages.hangout_id
        and h.host_id = auth.uid()
    )
    or
    exists (
      select 1
      from public.hangout_participants p
      where p.hangout_id = hangout_messages.hangout_id
        and p.user_id = auth.uid()
    )
  )

);


-- =====================================================
-- 3. TRUSTED API RETRIEVAL FUNCTION
-- AMENDMENT A2
-- =====================================================

create or replace function public.fetch_message_for_actor(
  p_hangout_id uuid,
  p_message_id uuid,
  p_actor_id uuid
)
returns table (
  id uuid,
  hangout_id uuid,
  sender_id uuid,
  content text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  v_hangout record;
begin

  -- Validate actor is active and a participant
  if not exists (
    select 1
    from public.hangout_participants p
    where p.hangout_id = p_hangout_id
      and p.user_id = p_actor_id
  )
  and not exists (
    select 1
    from public.hangouts h
    where h.id = p_hangout_id
      and h.host_id = p_actor_id
  ) then
    return; -- fail closed
  end if;


  -- Validate lifecycle
  select *
  into v_hangout
  from public.hangouts h
  where h.id = p_hangout_id;

  if v_hangout.cancelled_at is not null then
    return;
  end if;

  if v_hangout.ends_at <= now() - interval '7 days' then
    return;
  end if;


  -- Return the message
  return query
    select
      m.id,
      m.hangout_id,
      m.sender_id,
      m.content,
      m.created_at
    from public.hangout_messages m
    where m.id = p_message_id
      and m.hangout_id = p_hangout_id;

end;
$$;


-- =====================================================
-- 4. RESTRICT FUNCTION EXECUTION
-- =====================================================

revoke all
on function public.fetch_message_for_actor(uuid, uuid, uuid)
from public, anon, authenticated;

grant execute
on function public.fetch_message_for_actor(uuid, uuid, uuid)
to service_role;