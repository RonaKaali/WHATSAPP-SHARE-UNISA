-- Staf CS tidak boleh membaca profil staf lain (RLS profiles), tetapi Inbox perlu menampilkan
-- "Dipegang Sari" dan nama pengirim balasan. Fungsi ini hanya membuka nama tampilan (bukan email/peran),
-- dan hanya untuk pengguna aktif.
create or replace function public.staff_names(p_ids uuid[])
returns table (id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, coalesce(nullif(p.name, ''), 'Staf') as name
  from public.profiles p
  where (select private.is_active_user())
    and p.id = any (p_ids)
  limit 500;
$$;

revoke all on function public.staff_names(uuid[]) from public, anon;
grant execute on function public.staff_names(uuid[]) to authenticated;
