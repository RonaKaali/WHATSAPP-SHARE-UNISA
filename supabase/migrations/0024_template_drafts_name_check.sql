-- Perbaikan 0023: Postgres membatasi pengulangan regex sampai 255, jadi {1,512} gagal saat dievaluasi.
alter table pesan.template_drafts drop constraint template_drafts_name_check;
alter table pesan.template_drafts
  add constraint template_drafts_name_check check (name ~ '^[a-z0-9_]+$' and char_length(name) <= 512);
