-- Fixes for the gaps found in the next-steps audit
-- (docs/next-steps-status.md). Nothing here changes saved data.

-- Gap 1: several questions say "today", so a later check-in has to be the
-- same day. New sessions get "later_same_day". Sessions that already chose
-- "later_day" (the same day or another day) keep it.
alter table public.sessions drop constraint sessions_check_in_timing_check;
alter table public.sessions add constraint sessions_check_in_timing_check
  check (check_in_timing in ('right_after_activity', 'end_of_session', 'later_same_day', 'later_day'));
