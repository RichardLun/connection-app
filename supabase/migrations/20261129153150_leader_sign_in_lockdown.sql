-- Leader sign-in, part 2 of 2: the lockdown. Removes the "Open for now"
-- policies, so signed-in leaders only reach their own groups (through the
-- policies and functions from 20261129135017_leader_sign_in_additions and
-- 20261129152952_leader_sign_in_fixes), and anyone who isn't signed in
-- reaches nothing but the check-in functions. Apply it together with the
-- screens that sign leaders in: the screens before them read the tables
-- without signing in. tools/check-access.mjs tries it out first, inside a
-- transaction that is always rolled back.

-- Every group needs an owner first, or nobody could open it any more.
do $$
begin
  if exists (
    select 1 from public.groups g
     where not exists (
       select 1 from public.group_members m where m.group_id = g.id and m.role = 'owner'
     )
  ) then
    raise exception 'Some groups have no owner yet. Add an owner to group_members for each one first.';
  end if;
end;
$$;

drop policy "Open for now" on public.groups;
drop policy "Open for now" on public.people;
drop policy "Open for now" on public.sessions;
drop policy "Open for now" on public.attendance;
drop policy "Open for now" on public.answers;
drop policy "Open for now" on public.ticks;
drop policy "Open for now" on public.anonymous_answers;
drop policy "Open for now" on public.learning_answers;

-- Without an account there's no table access at all. Kids check in through
-- check_in_context and the save_..._by_token functions instead.
revoke all on
  public.groups, public.people, public.sessions, public.attendance,
  public.answers, public.ticks, public.anonymous_answers, public.learning_answers
  from anon;

-- The first save functions run with the caller's rights, so they still work
-- for a signed-in leader of the group, and for nobody else.
revoke execute on function
  public.save_check_in(uuid, uuid, jsonb, jsonb, text),
  public.save_anonymous_check_in(uuid, uuid, jsonb, text)
  from public, anon;

-- Lets the API see the change straight away.
notify pgrst, 'reload schema';
