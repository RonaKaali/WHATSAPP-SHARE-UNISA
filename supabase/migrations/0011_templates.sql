-- Fase 6: Template WhatsApp hasil sinkron dari Kirimdev (dibuat dan diajukan di dashboard Kirimdev).
-- Hanya sistem (service role) yang menulis; pengguna aktif membaca.

create table public.templates (
  id uuid primary key default gen_random_uuid(),
  whatsapp_account_id uuid not null references public.whatsapp_accounts (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 512),
  language text not null check (char_length(language) between 1 and 15),
  category text,
  status text not null,
  components jsonb,
  body_text text,
  variable_count integer not null default 0 check (variable_count between 0 and 100),
  -- Hanya Template berstatus approved yang masih ada di Kirimdev yang bisa dipilih untuk Kampanye baru.
  available boolean not null default false,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (whatsapp_account_id, name, language)
);
create index templates_available_idx on public.templates (whatsapp_account_id, available, name);

alter table public.templates enable row level security;
revoke all on public.templates from anon, authenticated;
grant select on public.templates to authenticated;
create policy "pengguna aktif membaca template" on public.templates
  for select to authenticated using ((select private.is_active_user()));

/**
 * Menyimpan hasil sinkron satu nomor WhatsApp dalam satu transaksi: Template dari Kirimdev di-upsert,
 * Template tersimpan yang tidak ada lagi di daftar ditandai tidak tersedia (tidak dihapus: Kampanye lama
 * tetap merujuknya).
 */
create function public.apply_template_sync(p_account_id uuid, p_templates jsonb, p_synced_at timestamptz)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  insert into public.templates (whatsapp_account_id, name, language, category, status, components, body_text, variable_count, available, synced_at)
  select p_account_id, t ->> 'name', t ->> 'language', t ->> 'category', t ->> 'status', t -> 'components',
         t ->> 'body_text', (t ->> 'variable_count')::integer, (t ->> 'available')::boolean, p_synced_at
  from jsonb_array_elements(p_templates) t
  on conflict (whatsapp_account_id, name, language) do update
    set category = excluded.category,
        status = excluded.status,
        components = excluded.components,
        body_text = excluded.body_text,
        variable_count = excluded.variable_count,
        available = excluded.available,
        synced_at = excluded.synced_at;

  update public.templates t
  set available = false, synced_at = p_synced_at
  where t.whatsapp_account_id = p_account_id
    and not exists (
      select 1 from jsonb_array_elements(p_templates) r
      where r ->> 'name' = t.name and r ->> 'language' = t.language
    );
end;
$$;

revoke execute on function public.apply_template_sync(uuid, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.apply_template_sync(uuid, jsonb, timestamptz) to service_role;
