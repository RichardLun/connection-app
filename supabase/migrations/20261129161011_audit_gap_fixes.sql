-- Fixes for the gaps found in the next-steps audit
-- (docs/next-steps-status.md). Nothing here changes saved data.

-- Gap 1: several questions say "today", so a later check-in has to be the
-- same day. New sessions get "later_same_day". Sessions that already chose
-- "later_day" (the same day or another day) keep it.
alter table public.sessions drop constraint sessions_check_in_timing_check;
alter table public.sessions add constraint sessions_check_in_timing_check
  check (check_in_timing in ('right_after_activity', 'end_of_session', 'later_same_day', 'later_day'));

-- Gap 2: "knew before" is asked once per kid, at their first check-in in a
-- session that asks it, rather than at their first check-in of any kind.
-- knew_before_asked says whether a kid has already answered or skipped it.
-- Check-ins from before November 2026 didn't record how it was answered;
-- back then it was asked at a kid's first check-in, so a check-in to one of
-- those sessions (no question list) counts as asked. checked_in_before
-- stays for check-in screens loaded before this change. Otherwise as in
-- 20261129152952_leader_sign_in_fixes.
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
                 select 1 from public.answers a where a.person_id = p.id),
               'knew_before_asked', exists (
                 select 1
                   from public.answers a
                   join public.sessions earlier on earlier.id = a.session_id
                  where a.person_id = p.id
                    and (a.knew_before_status is not null or earlier.questions is null))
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

-- Gap 4: a group added without choosing is group-only, as on the screens.
-- 20261123143233_keep_live_site_groups_named made it leader support for the
-- old group screen, which isn't live any more. Existing groups keep theirs.
alter table public.groups alter column report_privacy set default 'group_only';

-- Lets the API see the changes straight away.
notify pgrst, 'reload schema';
