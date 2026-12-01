-- Fase 11: Knowledge Base & Uji AI.
-- 1) FAQ per kategori dan catatan informasi (Knowledge Base; deskripsi Program Studi sudah ada di
--    kontak.study_programs.ai_description). Item nonaktif tidak masuk konteks AI.
-- 2) ai_runs: catatan setiap panggilan AI (tanpa isi pesan / data pribadi), termasuk dari halaman uji coba.
-- 3) Batas panjang pengaturan AI.
-- Disimpan di schema `sistem` bersama ai_settings, agar tidak perlu menambah schema ke Exposed schemas.

-- 1) Knowledge Base -------------------------------------------------------------------------------

create table sistem.faqs (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('pmb', 'biaya', 'beasiswa', 'daftar_ulang', 'orientasi', 'umum')),
  question text not null check (char_length(btrim(question)) between 1 and 500),
  answer text not null check (char_length(btrim(answer)) between 1 and 4000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index faqs_category_idx on sistem.faqs (category, is_active);
create trigger touch_updated_at before update on sistem.faqs
  for each row execute function private.touch_updated_at();

create table sistem.knowledge_notes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch_updated_at before update on sistem.knowledge_notes
  for each row execute function private.touch_updated_at();

alter table sistem.faqs enable row level security;
alter table sistem.knowledge_notes enable row level security;
revoke all on sistem.faqs, sistem.knowledge_notes from anon, authenticated;
grant select, insert, update, delete on sistem.faqs, sistem.knowledge_notes to authenticated;
create policy "admin mengelola FAQ" on sistem.faqs
  for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin mengelola catatan" on sistem.knowledge_notes
  for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

-- 2) Catatan panggilan AI ---------------------------------------------------------------------------

create table sistem.ai_runs (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references pesan.conversations (id) on delete set null,
  model text not null,
  prompt_tokens integer not null default 0 check (prompt_tokens >= 0),
  completion_tokens integer not null default 0 check (completion_tokens >= 0),
  -- Biaya dalam USD dari field `usage.cost` OpenRouter; null bila tidak dilaporkan.
  cost numeric(12, 6) check (cost is null or cost >= 0),
  latency_ms integer not null default 0 check (latency_ms >= 0),
  intent text check (intent in ('question', 'registration_interest', 'human_request', 'complaint', 'personal_data', 'opt_out', 'other')),
  confidence numeric(4, 3) check (confidence between 0 and 1),
  outcome text not null check (outcome in ('replied', 'handover', 'opt_out', 'error')),
  handover_reason text check (char_length(handover_reason) <= 200),
  error text check (char_length(error) <= 1000),
  is_playground boolean not null default false,
  created_by uuid references pengguna.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index ai_runs_created_idx on sistem.ai_runs (created_at desc);
create index ai_runs_conversation_idx on sistem.ai_runs (conversation_id) where conversation_id is not null;

alter table sistem.ai_runs enable row level security;
revoke all on sistem.ai_runs from anon, authenticated;
grant select on sistem.ai_runs to authenticated;
-- Ditulis hanya oleh sistem (service_role): pipeline AI dan halaman uji coba lewat server.
create policy "admin membaca catatan AI" on sistem.ai_runs
  for select to authenticated using ((select private.is_admin()));

-- 3) Batas panjang pengaturan AI ---------------------------------------------------------------------

alter table sistem.ai_settings
  add constraint ai_settings_style_length check (char_length(style_instructions) <= 4000),
  add constraint ai_settings_model_format check (model = '' or model ~ '^[A-Za-z0-9._:/-]{3,120}$'),
  add constraint ai_settings_registration_url_length check (registration_url is null or char_length(registration_url) <= 500);
