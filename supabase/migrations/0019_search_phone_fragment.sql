-- Pencarian nomor: potongan yang diawali 0 (mis. "0123456" dari tengah nomor) dulu selalu dibaca sebagai
-- awalan lokal 0812… → 62812…, sehingga tidak ditemukan. Sekarang keduanya dicari.
CREATE OR REPLACE FUNCTION kontak.search_contacts(p_query text DEFAULT ''::text, p_contact_type text DEFAULT NULL::text, p_study_program_id uuid DEFAULT NULL::uuid, p_cohort_year integer DEFAULT NULL::integer, p_label_id uuid DEFAULT NULL::uuid, p_consent_status text DEFAULT NULL::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0)
 RETURNS TABLE(id uuid, phone_e164 text, name text, contact_type text, study_program_id uuid, study_program_name text, study_program_level text, cohort_year smallint, consent_status text, consent_at timestamp with time zone, created_at timestamp with time zone, label_ids uuid[], total_count bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with term as (
    select
      nullif(btrim(coalesce(p_query, '')), '') as q,
      regexp_replace(coalesce(p_query, ''), '\D', '', 'g') as digits
  ),
  pattern as (
    select
      q,
      '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%' as name_like,
      -- Hanya kata kunci berbentuk nomor (minimal 4 digit) yang dicari di nomor.
      case
        when q is null or q !~ '^[0-9+()\s.-]+$' or length(digits) < 4 then null
        else '%' || digits || '%'
      end as phone_like,
      -- Awalan 0 bisa berarti nomor lokal (0812… → 62812…) atau sekadar potongan di tengah nomor;
      -- keduanya dicari.
      case
        when q is null or q !~ '^[0-9+()\s.-]+$' or length(digits) < 4 or digits not like '0%' then null
        else '%62' || substr(digits, 2) || '%'
      end as phone_like_local
    from term
  )
  select
    c.id,
    c.phone_e164,
    c.name,
    c.contact_type,
    c.study_program_id,
    sp.name,
    sp.level,
    c.cohort_year,
    c.consent_status,
    c.consent_at,
    c.created_at,
    array(select cl.label_id from kontak.contact_labels cl where cl.contact_id = c.id order by cl.created_at),
    count(*) over ()
  from kontak.contacts c
  cross join pattern p
  left join kontak.study_programs sp on sp.id = c.study_program_id
  where (p.q is null or c.name ilike p.name_like or (p.phone_like is not null and substr(c.phone_e164, 2) like p.phone_like)
         or (p.phone_like_local is not null and substr(c.phone_e164, 2) like p.phone_like_local))
    and (p_contact_type is null or c.contact_type = p_contact_type)
    and (p_study_program_id is null or c.study_program_id = p_study_program_id)
    and (p_cohort_year is null or c.cohort_year = p_cohort_year)
    and (p_consent_status is null or c.consent_status = p_consent_status)
    and (p_label_id is null or exists (
      select 1 from kontak.contact_labels cl where cl.contact_id = c.id and cl.label_id = p_label_id
    ))
  order by c.created_at desc, c.id
  limit least(greatest(coalesce(p_limit, 25), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$function$;
