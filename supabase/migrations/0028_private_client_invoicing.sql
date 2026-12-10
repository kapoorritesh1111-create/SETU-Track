begin;

create table if not exists public.client_invoice_profiles (
  org_id uuid not null references public.orgs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  primary key (org_id, project_id)
);
create table if not exists public.client_invoice_documents (
  export_id uuid primary key references public.project_exports(id) on delete restrict,
  org_id uuid not null references public.orgs(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete restrict,
  billing_month date not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  unique (org_id, project_id, billing_month)
);
alter table public.client_invoice_profiles enable row level security;
alter table public.client_invoice_documents enable row level security;
revoke all on public.client_invoice_profiles, public.client_invoice_documents from public, anon, authenticated;
grant select, insert, update on public.client_invoice_profiles to service_role;
grant select, insert on public.client_invoice_documents to service_role;

create or replace function public.issue_client_invoice(p_org uuid, p_project uuid, p_actor uuid, p_hash text, p_snapshot jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare new_id uuid;
declare start_date date := (p_snapshot->>'start')::date;
declare end_date date := (p_snapshot->>'end')::date;
declare number text := p_snapshot->>'number';
declare approved_hours numeric;
declare unresolved bigint;
declare configured_rate numeric;
declare matches bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text, 0));
  if not exists (select 1 from public.profiles where id=p_actor and org_id=p_org and role in ('owner','admin') and is_active)
    or not exists (select 1 from public.client_invoice_profiles where org_id=p_org and project_id=p_project)
    or not exists (select 1 from public.projects where org_id=p_org and id=p_project and is_active)
  then raise exception 'Invoice permission denied' using errcode='42501'; end if;
  if start_date is null or end_date is null or number is null or end_date > (now() at time zone 'America/New_York')::date
    or start_date <> date_trunc('month', start_date)::date or end_date <> (start_date + interval '1 month - 1 day')::date
    or (p_snapshot->>'hours')::numeric <=0 or (p_snapshot->>'amount')::numeric<=0
  then raise exception 'Invoice is not issuable' using errcode='22023'; end if;
  with recursive covered(id) as (
    select p_project union
    select p.id from public.projects p join covered c on p.parent_id=c.id where p.org_id=p_org
  )
  select coalesce(sum(round(e.hours_worked::numeric,2)) filter (where e.status='approved'),0),
    count(*) filter (where e.status in ('draft','submitted'))
  into approved_hours, unresolved
  from public.v_time_entries e join covered on e.project_id=covered.id
  where e.org_id=p_org and e.entry_date between start_date and end_date;
  select count(*),max(billing_rate) filter (where currency='USD' and effective_from<=start_date and (effective_to is null or effective_to>=end_date))
    into matches,configured_rate
  from public.project_budgets
  where org_id=p_org and project_id=p_project and effective_from<=end_date and (effective_to is null or effective_to>=start_date);
  if unresolved>0 or matches<>1 or configured_rate is null
    or approved_hours is distinct from (p_snapshot->>'hours')::numeric
    or configured_rate is distinct from (p_snapshot->>'rate')::numeric
    or round(approved_hours*configured_rate,2) is distinct from (p_snapshot->>'amount')::numeric
  then raise exception 'Approved time or contract changed; refresh the invoice' using errcode='40001'; end if;
  if exists (select 1 from public.project_exports where org_id=p_org and export_type='invoice'
    and ((project_id=p_project and period_start<=end_date and period_end>=start_date) or metadata->>'invoice_number'=number))
  then raise exception 'This invoice period or number is already in use' using errcode='23505'; end if;
  insert into public.project_exports
    (org_id,project_id,export_type,period_start,period_end,payload_hash,metadata,created_by,is_paid,total_hours,total_amount,currency)
  values (p_org,p_project,'invoice',start_date,end_date,p_hash,jsonb_build_object(
    'invoice_number',number,'invoice_date',p_snapshot->>'issue','due_date',p_snapshot->>'due',
    'service_start',p_snapshot->>'start','service_end',p_snapshot->>'end',
    'expected_payment_date',p_snapshot->>'expected','billing_rate',(p_snapshot->>'rate')::numeric,
    'source','setu_track'),p_actor,false,(p_snapshot->>'hours')::numeric,(p_snapshot->>'amount')::numeric,'USD')
  returning id into new_id;
  insert into public.client_invoice_documents(export_id,org_id,project_id,billing_month,snapshot)
    values(new_id,p_org,p_project,start_date,p_snapshot);
  insert into public.audit_log(org_id,actor_id,action,entity_type,entity_id,metadata)
    values(p_org,p_actor,'client_invoice.issued','client_invoice',new_id,jsonb_build_object('invoice_number',number));
  return new_id;
end $$;
revoke all on function public.issue_client_invoice(uuid,uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.issue_client_invoice(uuid,uuid,uuid,text,jsonb) to service_role;
commit;
