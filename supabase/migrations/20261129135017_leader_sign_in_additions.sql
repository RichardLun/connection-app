-- Leader sign-in, part 1 of 2: everything sign-in needs, added next to the
-- "Open for now" policies so the live site keeps working until part 2
-- (the leader_sign_in_lockdown migration) removes them. Strictly
-- additive: new tables, columns, functions, triggers and policies. The only
-- data written is each existing session's new check-in token.

-- Who can use each group. Access comes only from this table, never from an
-- email address: addresses aren't checked when someone signs up.
create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'leader')),
  added_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_members_user_id_idx on public.group_members (user_id);
create unique index group_members_one_owner_idx on public.group_members (group_id) where role = 'owner';

-- Links an owner sends to a co-leader. Each works once, for 14 days.
create table public.group_invites (
  token uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz
);

create index group_invites_group_id_idx on public.group_invites (group_id);

-- Both tables are only reached through the functions below, apart from
-- members reading who leads their own groups.
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;
revoke all on public.group_members, public.group_invites from anon, authenticated;
grant select on public.group_members to authenticated;

-- Whoever makes a group owns it. On the live site (no sign-in yet) this
-- stays empty, and those groups are given an owner before part 2.
alter table public.groups
  add column created_by uuid default auth.uid() references auth.users (id) on delete set null;

-- Kids check in with an unguessable link per session instead of an account.
-- A volatile default gives every existing session its own token.
alter table public.sessions
  add column checkin_token uuid not null default gen_random_uuid(),
  add constraint sessions_checkin_token_key unique (checkin_token);

-- The helpers the policies use. Security definer, so a policy on one table
-- can look at group_members without its own policy getting in the way.
create function public.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group_id and m.user_id = (select auth.uid())
  );
$$;

create function public.is_group_owner(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members m
     where m.group_id = p_group_id and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

create function public.is_session_member(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sessions s
      join public.group_members m on m.group_id = s.group_id
     where s.id = p_session_id and m.user_id = (select auth.uid())
  );
$$;

-- Makes the creator the owner. After insert, because group_members points
-- at the new group.
create function public.add_group_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.group_members (group_id, user_id, role)
    values (new.id, new.created_by, 'owner');
  end if;
  return new;
end;
$$;

create trigger groups_add_owner
  after insert on public.groups
  for each row execute function public.add_group_owner();

-- The creator can see their group straight away, so saving a new group can
-- return it (that check runs before the owner row above exists). Keeping
-- created_by fixed stops anyone giving themselves that view later.
create function public.keep_group_creator()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_by := old.created_by;
  return new;
end;
$$;

create trigger groups_keep_creator
  before update of created_by on public.groups
  for each row execute function public.keep_group_creator();

-- Signed-in members can read and change their own groups' rows. These sit
-- next to "Open for now" until part 2 removes it.
create policy "Members see their groups" on public.groups
  for select to authenticated
  using (public.is_group_member(id) or created_by = (select auth.uid()));
create policy "Leaders add groups they own" on public.groups
  for insert to authenticated
  with check (created_by = (select auth.uid()));
create policy "Members change their groups" on public.groups
  for update to authenticated
  using (public.is_group_member(id))
  with check (public.is_group_member(id));
create policy "Owners delete their groups" on public.groups
  for delete to authenticated
  using (public.is_group_owner(id));

create policy "Members use their groups' kids" on public.people
  for all to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));
create policy "Members use their groups' sessions" on public.sessions
  for all to authenticated
  using (public.is_group_member(group_id))
  with check (public.is_group_member(group_id));

create policy "Members use their sessions' attendance" on public.attendance
  for all to authenticated
  using (public.is_session_member(session_id))
  with check (public.is_session_member(session_id));
create policy "Members use their sessions' answers" on public.answers
  for all to authenticated
  using (public.is_session_member(session_id))
  with check (public.is_session_member(session_id));
create policy "Members use their sessions' ticks" on public.ticks
  for all to authenticated
  using (public.is_session_member(session_id))
  with check (public.is_session_member(session_id));
create policy "Members use their sessions' anonymous answers" on public.anonymous_answers
  for all to authenticated
  using (public.is_session_member(session_id))
  with check (public.is_session_member(session_id));
create policy "Members use their sessions' learning answers" on public.learning_answers
  for all to authenticated
  using (public.is_session_member(session_id))
  with check (public.is_session_member(session_id));

create policy "Members see who leads their groups" on public.group_members
  for select to authenticated
  using (public.is_group_member(group_id));

-- Sharing a group. Only its owner invites or removes leaders, and the owner
-- can't be removed.
create function public.create_group_invite(p_group_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token uuid;
begin
  if not public.is_group_owner(p_group_id) then
    raise exception 'Only the group''s owner can invite leaders.' using errcode = '42501';
  end if;
  insert into public.group_invites (group_id, created_by)
  values (p_group_id, auth.uid())
  returning token into v_token;
  return v_token;
end;
$$;

-- Gives back the group's id. Opening a link for a group you already lead
-- just goes to the group and leaves the link for whoever it was meant for.
create function public.accept_group_invite(p_token uuid)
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
  if v_invite.used_by is not null then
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

create function public.remove_group_leader(p_group_id uuid, p_user_id uuid)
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
end;
$$;

-- The leaders of a group, with their sign-in emails, for its members only.
create function public.list_group_leaders(p_group_id uuid)
returns table (user_id uuid, email text, role text, added_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.added_at
    from public.group_members m
    join auth.users u on u.id = m.user_id
   where m.group_id = p_group_id and public.is_group_member(p_group_id)
   order by m.role = 'owner' desc, m.added_at, u.email;
$$;

-- What the check-in screen needs for one session, found by its token, and
-- nothing else: no answers and no other sessions. checked_in is this
-- session; checked_in_before is any session in the group, this one included
-- (who knew who is only asked at a kid's first check-in). Groups without
-- names get no names. Gives null for an unknown token.
create function public.check_in_context(p_token uuid)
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
         -- Who knew who can name anyone in the group; otherwise only the
         -- kids marked as here are needed.
         and (g.check_in_mode = 'names_and_interactions' or exists (
           select 1 from public.attendance a where a.session_id = s.id and a.person_id = p.id))
    ), '[]'::jsonb) end
  )
    from public.sessions s
    join public.groups g on g.id = s.group_id
   where s.checkin_token = p_token;
$$;

-- Saving a check-in by token, for kids without an account. Both find the
-- session from the token and then run the existing all-or-nothing save, with
-- all of its checks.
create function public.save_check_in_by_token(
  p_token uuid,
  p_person_id uuid,
  p_answer jsonb,
  p_ticks jsonb default '[]'::jsonb,
  p_learning_answer text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_answer jsonb := coalesce(p_answer, '{}'::jsonb);
  v_ticks jsonb := coalesce(p_ticks, '[]'::jsonb);
  v_status text;
begin
  select s.id into v_session_id from public.sessions s where s.checkin_token = p_token;
  if not found then
    raise exception 'This check-in link doesn''t work any more. Ask your leader for a new check-in link.';
  end if;
  -- Who knew who is only asked at a kid's first check-in. When a kid checks
  -- in again, the screen can't see their earlier answer (kids can't read
  -- answers), so the earlier picks and how they were answered are kept here,
  -- as the screen used to do itself.
  if jsonb_typeof(v_answer) = 'object' and jsonb_typeof(v_ticks) = 'array'
     and v_answer ->> 'knew_before_status' is null then
    select a.knew_before_status into v_status
      from public.answers a
     where a.session_id = v_session_id and a.person_id = p_person_id;
    if v_status is not null then
      v_answer := v_answer || jsonb_build_object('knew_before_status', v_status);
    end if;
    v_ticks := v_ticks || coalesce((
      select jsonb_agg(jsonb_build_object('to_person', t.to_person, 'knew_before', true))
        from public.ticks t
       where t.session_id = v_session_id and t.from_person = p_person_id and t.knew_before
    ), '[]'::jsonb);
  end if;
  perform public.save_check_in(v_session_id, p_person_id, v_answer, v_ticks, p_learning_answer);
end;
$$;

create function public.save_anonymous_check_in_by_token(
  p_token uuid,
  p_response_id uuid,
  p_answer jsonb,
  p_learning_answer text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  select s.id into v_session_id from public.sessions s where s.checkin_token = p_token;
  if not found then
    raise exception 'This check-in link doesn''t work any more. Ask your leader for a new check-in link.';
  end if;
  perform public.save_anonymous_check_in(v_session_id, p_response_id, p_answer, p_learning_answer);
end;
$$;

-- New functions can be run by everyone unless told otherwise.
revoke execute on function
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.is_session_member(uuid),
  public.add_group_owner(),
  public.keep_group_creator(),
  public.create_group_invite(uuid),
  public.accept_group_invite(uuid),
  public.remove_group_leader(uuid, uuid),
  public.list_group_leaders(uuid),
  public.check_in_context(uuid),
  public.save_check_in_by_token(uuid, uuid, jsonb, jsonb, text),
  public.save_anonymous_check_in_by_token(uuid, uuid, jsonb, text)
  from public, anon, authenticated;

grant execute on function
  public.is_group_member(uuid),
  public.is_group_owner(uuid),
  public.is_session_member(uuid),
  public.create_group_invite(uuid),
  public.accept_group_invite(uuid),
  public.remove_group_leader(uuid, uuid),
  public.list_group_leaders(uuid)
  to authenticated;

grant execute on function
  public.check_in_context(uuid),
  public.save_check_in_by_token(uuid, uuid, jsonb, jsonb, text),
  public.save_anonymous_check_in_by_token(uuid, uuid, jsonb, text)
  to anon, authenticated;

-- Lets the API see the changes straight away.
notify pgrst, 'reload schema';
