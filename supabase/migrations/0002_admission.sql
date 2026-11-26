-- 1. Add capacity to hangouts
alter table public.hangouts
  add column guest_capacity int not null default 5 check (guest_capacity between 1 and 20);

-- 2. Add a function to handle atomic instant join
create or replace function public.join_hangout(p_hangout_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hangout record;
  v_current_count int;
begin
  -- Lock the hangout row so two people can't join at the exact same time
  select * into v_hangout from public.hangouts where id = p_hangout_id for update;
  
  if not found then
    return 'error: hangout not found';
  end if;

  -- Check if already joined
  if exists (select 1 from public.hangout_participants where hangout_id = p_hangout_id and user_id = auth.uid()) then
    return 'error: already joined';
  end if;

  -- Count current participants
  select count(*) into v_current_count 
  from public.hangout_participants 
  where hangout_id = p_hangout_id;

  -- Check capacity
  if v_current_count >= v_hangout.guest_capacity then
    return 'error: hangout is full';
  end if;

  -- Insert participant
  insert into public.hangout_participants (hangout_id, user_id)
  values (p_hangout_id, auth.uid());

  return 'success';
end;
$$;