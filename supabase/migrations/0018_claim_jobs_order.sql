-- claim_jobs memilih job tertua, tetapi `update … returning` tidak menjamin urutan baris yang dikembalikan.
-- Runner mengerjakan job sesuai urutan hasil, jadi job lebih baru kadang dikerjakan lebih dulu dan job tertua
-- yang tidak sempat dikerjakan sebelum batas waktu dikembalikan ke antrian. Hasil kini diurutkan.
create or replace function sistem.claim_jobs(p_limit integer, p_lock_seconds integer, p_types text[] default null::text[], p_now timestamp with time zone default now())
returns setof sistem.jobs
language sql
set search_path to ''
as $function$
  with claimed as (
    update sistem.jobs j
    set status = 'running',
        attempts = j.attempts + 1,
        locked_until = p_now + make_interval(secs => p_lock_seconds)
    where j.id in (
      select id from sistem.jobs
      where ((status = 'pending' and run_at <= p_now) or (status = 'running' and locked_until < p_now))
        and (p_types is null or type = any (p_types))
      order by run_at, id
      limit least(greatest(p_limit, 1), 50)
      for update skip locked
    )
    returning j.*
  )
  select * from claimed order by run_at, id;
$function$;
