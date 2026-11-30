-- Temuan Supabase advisor (performa): dua policy SELECT di profiles digabung menjadi satu,
-- dan auth.uid() dibungkus select agar dihitung sekali per query, bukan per baris.
-- Perilakunya sama: pengguna membaca profilnya sendiri, Admin aktif membaca semua profil.
drop policy "admin membaca semua profil" on public.profiles;
drop policy "profil sendiri bisa dibaca" on public.profiles;

create policy "membaca profil sendiri atau semua bila admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
