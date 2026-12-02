begin;

create table if not exists public.application_submission_rate_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null default now(),
  request_count integer not null check (request_count > 0)
);

create index if not exists application_submission_rate_limits_window_idx
on public.application_submission_rate_limits (window_started_at);

alter table public.application_submission_rate_limits enable row level security;
revoke all on table public.application_submission_rate_limits
from public, anon, authenticated;

create or replace function public.consume_application_rate_limit(
  p_ip_hash text,
  p_max_requests integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  allowed boolean;
begin
  if p_ip_hash !~ '^[0-9a-f]{64}$'
    or p_max_requests < 1
    or p_window_seconds < 1
  then
    raise exception 'Invalid rate limit parameters';
  end if;

  insert into public.application_submission_rate_limits (
    ip_hash,
    window_started_at,
    request_count
  )
  values (p_ip_hash, pg_catalog.now(), 1)
  on conflict (ip_hash) do update
  set
    window_started_at = case
      when public.application_submission_rate_limits.window_started_at
        <= pg_catalog.now() - pg_catalog.make_interval(secs => p_window_seconds)
      then pg_catalog.now()
      else public.application_submission_rate_limits.window_started_at
    end,
    request_count = case
      when public.application_submission_rate_limits.window_started_at
        <= pg_catalog.now() - pg_catalog.make_interval(secs => p_window_seconds)
      then 1
      else least(
        public.application_submission_rate_limits.request_count + 1,
        p_max_requests + 1
      )
    end
  returning request_count <= p_max_requests into allowed;

  return allowed;
end;
$$;

revoke all on function public.consume_application_rate_limit(text, integer, integer)
from public, anon, authenticated;
grant execute on function public.consume_application_rate_limit(text, integer, integer)
to service_role;

commit;
