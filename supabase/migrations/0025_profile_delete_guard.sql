-- Hapus akun pengguna (Admin membuat akun langsung dengan password, tanpa undangan).
-- Akun dihapus lewat Auth admin API; profilnya ikut terhapus (on delete cascade).
-- Aturan yang sama dengan perubahan status: Admin aktif terakhir tidak boleh hilang.
create function private.guard_profile_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and old.is_active then
    -- Kunci baris Admin aktif agar dua penghapusan bersamaan tidak menghabiskan Admin.
    perform 1 from pengguna.profiles where role = 'admin' and is_active for update;
    if not exists (
      select 1 from pengguna.profiles where role = 'admin' and is_active and id <> old.id
    ) then
      raise exception 'Harus ada minimal satu Admin aktif.' using errcode = 'P0001';
    end if;
  end if;
  return old;
end;
$$;

create trigger guard_profile_delete
  before delete on pengguna.profiles
  for each row execute function private.guard_profile_delete();

revoke execute on function private.guard_profile_delete() from public, anon, authenticated;
