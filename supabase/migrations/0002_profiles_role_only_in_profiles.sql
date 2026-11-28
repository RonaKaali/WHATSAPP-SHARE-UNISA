-- Peran pengguna hanya disimpan & diubah di public.profiles.
-- Supabase Auth mengisi app_metadata SETELAH baris auth.users dibuat, jadi trigger tidak bisa
-- membacanya dengan andal. User baru selalu menjadi Staf CS; Admin menaikkan peran lewat profil.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''), 'cs');
  return new;
end;
$$;
