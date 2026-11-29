-- Fixes to 20261129135017_leader_sign_in_additions, found in review before
-- the lockdown. Still additive: four functions change (keeping their
-- grants), and nothing else.

-- An invite stays used even after the leader who used it deletes their
-- account: that clears used_by, but not used_at.
create or replace function public.accept_group_invite(p_token uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invite public.group_invites;
begin
  if auth.uid() is null then
    raise exception 'Sign in first, then open the invite link again.' using errcode = '42501';
  end if;
  select * into v_invite from public.group_invites where token = p_token for update;
  if not found then
    raise exception 'This invite link doesn''t work. Ask the group''s owner for a new one.';
  end if;
  if public.is_group_member(v_invite.group_id) then
    return v_invite.group_id;
  end if;
  if v_invite.used_at is not null or v_invite.used_by is not null then
    raise exception 'This invite link has already been used. Ask the group''s owner for a new one.';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'This invite link has expired. Ask the group''s owner for a new one.';
  end if;
  insert into public.group_members (group_id, user_id, role)
  values (v_invite.group_id, auth.uid(), 'leader');
  update public.group_invites set used_by = auth.uid(), used_at = now() where token = p_token;
  return v_invite.group_id;
end;
$$;

-- created_by can be cleared (deleting the creator's account does that, and
-- the foreign key needs it to), but never changed to someone else.
create or replace function public.keep_group_creator()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.created_by is not null then
    new.created_by := old.created_by;
  end if;
  return new;
end;
$$;

-- A removed leader may have kept the group's check-in links, so they all
-- change. The session screen always shows the current one.
create or replace function public.remove_group_leader(p_group_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'Only the group''s owner can remove leaders.' using errcode = '42501';
  end if;
  delete from public.group_members
   where group_id = p_group_id and user_id = p_user_id and role = 'leader';
  if not found then
    raise exception 'That leader isn''t in this group.';
  end if;
  update public.sessions set checkin_token = gen_random_uuid() where group_id = p_group_id;
end;
$$;

-- As before, except kids who aren't here are only listed when the session
-- asks who knew who (anyone in the group counts for that question).
create or replace function public.check_in_context(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'group', jsonb_build_object('id', g.id, 'name', g.name, 'check_in_mode', g.check_in_mode),
    'session', jsonb_build_object(
      'number', s.number,
      'questions', to_jsonb(s.questions),
      'learning_question', s.learning_question
    ),
    'people', case when g.check_in_mode = 'anonymous_survey' then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id,
               'name', p.name,
               'present', exists (
                 select 1 from public.attendance a where a.session_id = s.id and a.person_id = p.id),
               'checked_in', exists (
                 select 1 from public.answers a where a.session_id = s.id and a.person_id = p.id),
               'checked_in_before', exists (
                 select 1 from public.answers a where a.person_id = p.id)
             ) order by p.name, p.id)
        from public.people p
       where p.group_id = g.id
         and ((g.check_in_mode = 'names_and_interactions'
               and (s.questions is null or 'knew_before' = any (s.questions)))
              or exists (
                select 1 from public.attendance a where a.session_id = s.id and a.person_id = p.id))
    ), '[]'::jsonb) end
  )
    from public.sessions s
    join public.groups g on g.id = s.group_id
   where s.checkin_token = p_token;
$$;

-- Lets the API see the changes straight away.
notify pgrst, 'reload schema';
