-- Fase 4: Impor Kontak dari CSV/Excel.
-- Baris sudah divalidasi di server (src/domain/contact-import.ts); fungsi ini menyimpan semuanya dalam
-- satu transaksi: bila satu baris gagal (constraint atau trigger), tidak ada yang tersimpan.
--
-- security definer karena kolom `source` hanya boleh diisi sistem (lihat 0005). auth.uid() tetap
-- pengguna yang memanggil, jadi trigger Persetujuan dan riwayatnya mencatat Admin yang mengimpor.

create function public.import_contacts(p_rows jsonb, p_update_existing boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  v_contact public.contacts%rowtype;
  v_id uuid;
  v_label text;
  v_label_id uuid;
  v_inserted integer;
  v_status text;
  v_created integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
  v_labels_created integer := 0;
begin
  if not private.is_admin() then
    raise exception 'Hanya Admin yang bisa mengimpor Kontak.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 5000 then
    raise exception 'Data impor harus berupa daftar berisi maksimal 5000 baris.' using errcode = '22023';
  end if;

  for r in select value from jsonb_array_elements(p_rows) loop
    v_status := nullif(r ->> 'consent_status', '');

    select * into v_contact from public.contacts where phone_e164 = r ->> 'phone_e164' for update;

    if found then
      if not coalesce(p_update_existing, false) then
        v_skipped := v_skipped + 1;
        continue;
      end if;
      -- Kolom kosong di file tidak mengosongkan data lama. Persetujuan hanya diubah bila statusnya berbeda,
      -- agar impor ulang tidak membuat riwayat Persetujuan palsu.
      update public.contacts c set
        name = coalesce(nullif(r ->> 'name', ''), c.name),
        contact_type = coalesce(nullif(r ->> 'contact_type', ''), c.contact_type),
        study_program_id = coalesce((r ->> 'study_program_id')::uuid, c.study_program_id),
        cohort_year = coalesce((r ->> 'cohort_year')::smallint, c.cohort_year),
        consent_status = case when v_status is not null and v_status <> c.consent_status then v_status else c.consent_status end,
        consent_at = case when v_status is not null and v_status <> c.consent_status then (r ->> 'consent_at')::timestamptz else c.consent_at end,
        consent_source = case when v_status is not null and v_status <> c.consent_status then r ->> 'consent_source' else c.consent_source end
      where c.id = v_contact.id;
      v_id := v_contact.id;
      v_updated := v_updated + 1;
    else
      insert into public.contacts
        (phone_e164, name, contact_type, study_program_id, cohort_year, source, consent_status, consent_at, consent_source)
      values (
        r ->> 'phone_e164',
        coalesce(r ->> 'name', ''),
        coalesce(nullif(r ->> 'contact_type', ''), 'unknown'),
        (r ->> 'study_program_id')::uuid,
        (r ->> 'cohort_year')::smallint,
        'import',
        coalesce(v_status, 'unknown'),
        case when v_status is null then null else (r ->> 'consent_at')::timestamptz end,
        case when v_status is null then null else r ->> 'consent_source' end
      )
      returning id into v_id;
      v_created := v_created + 1;
    end if;

    for v_label in select btrim(value) from jsonb_array_elements_text(coalesce(r -> 'labels', '[]'::jsonb)) loop
      continue when v_label = '';
      insert into public.labels (name) values (v_label) on conflict ((lower(name))) do nothing;
      get diagnostics v_inserted = row_count;
      v_labels_created := v_labels_created + v_inserted;
      select id into v_label_id from public.labels where lower(name) = lower(v_label);
      insert into public.contact_labels (contact_id, label_id) values (v_id, v_label_id) on conflict do nothing;
    end loop;
  end loop;

  return jsonb_build_object(
    'created', v_created,
    'updated', v_updated,
    'skipped', v_skipped,
    'labels_created', v_labels_created
  );
end;
$$;

revoke execute on function public.import_contacts(jsonb, boolean) from public, anon;
grant execute on function public.import_contacts(jsonb, boolean) to authenticated;
