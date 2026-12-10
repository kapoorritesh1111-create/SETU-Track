-- Hours-first time logging. Existing clock entries and payroll snapshots are not rewritten.
begin;
set local lock_timeout = '5s';

alter table public.time_entries
  add column duration_minutes integer,
  add constraint time_entries_duration_mode_check
    check (
      duration_minutes is null or (
        duration_minutes between 1 and 1440
        and time_in is null and time_out is null and lunch_hours = 0
      )
    );

comment on column public.time_entries.duration_minutes is
  'Net minutes worked, excluding breaks. NULL keeps the existing clock calculation.';

-- Keep column names, types, order, grants and security-invoker behavior of the live view.
create or replace view public.v_time_entries
with (security_invoker = true) as
select
  te.id,
  te.org_id,
  te.user_id,
  te.entry_date,
  te.time_in,
  te.time_out,
  te.lunch_hours,
  te.project_id,
  te.notes,
  te.mileage,
  te.status,
  te.approved_by,
  te.approved_at,
  te.created_at,
  te.updated_at,
  te.hourly_rate_snapshot,
  p.full_name,
  coalesce(te.project_name_snapshot, pr.name) as project_name,
  case
    when te.duration_minutes is not null then te.duration_minutes::numeric / 60.0
    when te.time_in is null or te.time_out is null then null::numeric
    else greatest(
      extract(epoch from (te.time_out - te.time_in)) / 3600.0 - coalesce(te.lunch_hours, 0::numeric),
      0::numeric
    )
  end as hours_worked
from public.time_entries te
left join public.profiles p on p.id = te.user_id
left join public.projects pr on pr.id = te.project_id;

notify pgrst, 'reload schema';
commit;
