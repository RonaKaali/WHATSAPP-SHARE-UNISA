"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, RefreshCcw, Upload, UserPlus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { NativeSelect } from "@/components/native-select";
import { Notice } from "@/components/notice";
import { Panel } from "@/components/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatPhone } from "@/domain/contacts";
import {
  IMPORT_COLUMN,
  IMPORT_FIELDS,
  IMPORT_FIELD_HINT,
  IMPORT_FIELD_LABEL,
  IMPORT_MAX_BYTES,
  IMPORT_MAX_ROWS,
  applyMapping,
  cellText,
  guessMapping,
  parseCsv,
  rejectedRowsCsv,
  splitSheet,
  type ImportField,
  type ImportMapping,
  type SheetRow,
} from "@/domain/contact-import";
import { checkImport, runImport, type ImportPreview, type ImportResult } from "./actions";
import { useFormat, useT } from "@/i18n/client";

type Sheet = { fileName: string; headers: string[]; rows: SheetRow[] };
type Preview = Extract<ImportPreview, { ok: true }>;
type Done = Extract<ImportResult, { ok: true }>;

const PREVIEW_LIMIT = 50;

async function readFile(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) return parseCsv(await file.text());
  if (name.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    // Angka dibaca sebagai teks apa adanya, agar nomor panjang tidak dibulatkan.
    const data = await readSheet(file, { parseNumber: (s: string) => s });
    return data.map((row) => row.map((cell) => cellText(cell)));
  }
  if (name.endsWith(".xls")) throw new Error("File .xls (Excel lama) belum didukung. Simpan ulang sebagai .xlsx atau CSV.");
  throw new Error("Pilih file .csv atau .xlsx.");
}

function download(fileName: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function Steps({ current }: { current: 1 | 2 | 3 | 4 }) {
  const t = useT();
  const steps = ["Unggah file", "Cocokkan kolom", "Periksa data", "Selesai"];
  return (
    <ol className="flex flex-wrap gap-x-6 gap-y-2 text-[13px]" aria-label={t("Langkah impor")}>
      {steps.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "current" : "todo";
        return (
          <li key={label} aria-current={state === "current" ? "step" : undefined} className="flex items-center gap-2">
            <span
              className={`grid size-6 place-items-center rounded-full text-[12px] font-bold ${
                state === "done" ? "bg-unisa-green text-white" : state === "current" ? "unisa-pill-dark" : "bg-unisa-canvas text-unisa-muted"
              }`}
            >
              {state === "done" ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : n}
            </span>
            <span className={state === "todo" ? "text-unisa-muted" : "font-semibold text-unisa-text"}>{t(label)}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Count({ label, value, tone, note }: { label: string; value: number; tone: "green" | "gold" | "muted" | "danger"; note: string }) {
  const number = useFormat().number;
  const color = { green: "text-unisa-accent", gold: "text-unisa-gold-text", muted: "text-unisa-text", danger: "text-unisa-danger" }[tone];
  return (
    <div className="grid gap-0.5 rounded-xl border border-unisa-border bg-unisa-surface px-4 py-3.5">
      <span className="text-[12.5px] font-semibold text-unisa-muted">{label}</span>
      <span className={`text-[28px] leading-tight font-bold tabular-nums ${color}`}>{number(value)}</span>
      <span className="text-[12px] text-unisa-muted">{note}</span>
    </div>
  );
}

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-[16px] font-extrabold text-unisa-text">{children}</h2>
      {aside}
    </div>
  );
}

export function ImportWizard() {
  const t = useT();
  const number = useFormat().number;
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<ImportMapping | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<"baru" | "ada" | "ditolak" | "duplikat">("baru");

  const records = useMemo(() => (sheet && mapping ? applyMapping(sheet.rows, mapping) : []), [sheet, mapping]);
  const cellsByLine = useMemo(() => new Map((sheet?.rows ?? []).map((r) => [r.line, r.cells])), [sheet]);

  function reset() {
    setSheet(null);
    setMapping(null);
    setPreview(null);
    setDone(null);
    setError(null);
    setUpdateExisting(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function onFile(file: File | undefined) {
    setError(null);
    setPreview(null);
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) {
      setError(t("File berukuran {size} MB. Maksimal {max} MB.", { size: (file.size / 1024 / 1024).toFixed(1), max: IMPORT_MAX_BYTES / 1024 / 1024 }));
      return;
    }
    setReading(true);
    try {
      const { headers, rows } = splitSheet(await readFile(file));
      if (headers.length === 0 || rows.length === 0) throw new Error("File kosong. Baris pertama harus berisi judul kolom, diikuti data Kontak.");
      if (rows.length > IMPORT_MAX_ROWS) {
        throw new Error(t("File berisi {n} baris data. Maksimal {max} baris per impor; bagi file menjadi beberapa bagian.", { n: number(rows.length), max: number(IMPORT_MAX_ROWS) }));
      }
      setSheet({ fileName: file.name, headers, rows });
      setMapping(guessMapping(headers));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "File tidak bisa dibaca. Pastikan formatnya .csv atau .xlsx.");
      if (fileInput.current) fileInput.current.value = "";
    } finally {
      setReading(false);
    }
  }

  function check() {
    setError(null);
    startTransition(async () => {
      const result = await checkImport(records);
      if (!result.ok) return setError(result.message);
      setPreview(result);
      setTab(result.toCreate.length > 0 ? "baru" : result.existing.length > 0 ? "ada" : "ditolak");
    });
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const result = await runImport(records, updateExisting);
      if (!result.ok) return setError(result.message);
      setDone(result);
    });
  }

  function downloadRejected(rejected: { line: number; reasons: string[] }[]) {
    if (!sheet) return;
    const rows = rejected.map((r) => ({ ...r, cells: cellsByLine.get(r.line) ?? [] }));
    const base = sheet.fileName.replace(/\.[^.]+$/, "");
    download(`${base}-baris-ditolak.csv`, rejectedRowsCsv(sheet.headers, rows));
  }

  const step = done ? 4 : preview ? 3 : sheet ? 2 : 1;
  const errorNotice = error ? <Notice tone="error">{t(error)}</Notice> : null;

  // ---- Langkah 4: hasil -------------------------------------------------------------------------
  if (done) {
    return (
      <div className="grid gap-5">
        <Steps current={4} />
        <Panel className="grid gap-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-6 text-unisa-accent" aria-hidden="true" />
            <div className="grid gap-1">
              <h2 className="text-[18px] font-extrabold">{t("Impor selesai")}</h2>
              <p className="text-[14px] text-unisa-muted">
                {sheet?.fileName}
                {done.labelsCreated > 0 ? `. ${t("{n} label baru dibuat.", { n: number(done.labelsCreated) })}` : "."}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-4 gap-3 max-[860px]:grid-cols-2">
            <Count label={t("Dibuat")} value={done.created} tone="green" note={t("Kontak baru")} />
            <Count label={t("Diperbarui")} value={done.updated} tone="gold" note={t("Kontak yang sudah ada")} />
            <Count label={t("Dilewati")} value={done.skipped} tone="muted" note={t("Sudah ada atau ganda di file")} />
            <Count label={t("Ditolak")} value={done.rejected.length} tone="danger" note={t("Tidak disimpan")} />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link href="/contacts" className={buttonVariants({ size: "lg" })}>
              {t("Lihat Kontak")}</Link>
            {done.rejected.length > 0 ? (
              <Button variant="outline" size="lg" onClick={() => downloadRejected(done.rejected)}>
                <Download aria-hidden="true" /> {t("Unduh baris ditolak")}</Button>
            ) : null}
            <Button variant="ghost" size="lg" onClick={reset}>
              <RefreshCcw aria-hidden="true" /> {t("Impor file lain")}</Button>
          </div>
        </Panel>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <Steps current={step} />

      {/* ---- Langkah 1: unggah ------------------------------------------------------------------- */}
      {!sheet ? (
        <div className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-5 max-[1080px]:grid-cols-1">
          <Panel className="grid content-start gap-4">
            <label
              htmlFor={inputId}
              className="grid cursor-pointer justify-items-center gap-3 rounded-xl border-2 border-dashed border-unisa-border-mint bg-unisa-cream px-6 py-10 text-center transition-colors hover:border-unisa-green/50 focus-within:border-unisa-green"
            >
              <span className="grid size-12 place-items-center rounded-xl bg-unisa-mint text-unisa-accent">
                <Upload className="size-5" aria-hidden="true" />
              </span>
              <span className="text-[15px] font-semibold text-unisa-text">{reading ? t("Membaca file…") : t("Pilih file CSV atau Excel (.xlsx)")}</span>
              <span className="text-[13px] text-unisa-muted">
                {t("Maksimal {mb} MB dan {rows} baris data per file.", { mb: IMPORT_MAX_BYTES / 1024 / 1024, rows: number(IMPORT_MAX_ROWS) })}
              </span>
              <input
                ref={fileInput}
                id={inputId}
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                disabled={reading}
                onChange={(e) => onFile(e.target.files?.[0])}
              />
            </label>
            {errorNotice}
            <div className="grid gap-2 rounded-xl bg-unisa-canvas px-4 py-3.5">
              <p className="text-[13.5px] font-semibold">{t("Belum punya file?")}</p>
              <p className="text-[13px] text-unisa-muted">{t("Unduh file contoh, isi data Kontak mulai baris kedua, lalu unggah di sini.")}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <a href="/contoh-impor-kontak.xlsx" download className={buttonVariants({ variant: "outline" })}>
                  <FileSpreadsheet aria-hidden="true" /> {t("Contoh Excel")}</a>
                <a href="/contoh-impor-kontak.csv" download className={buttonVariants({ variant: "outline" })}>
                  <Download aria-hidden="true" /> {t("Contoh CSV")}</a>
              </div>
            </div>
          </Panel>

          <section className="overflow-hidden unisa-card">
            <div className="border-b border-unisa-border px-6 py-4 max-[860px]:px-4">
              <h2 className="text-[15px] font-extrabold">{t("Kolom yang dibaca")}</h2>
              <p className="text-[13px] text-unisa-muted">{t("Hanya nomor WhatsApp yang wajib. Urutan kolom bebas.")}</p>
            </div>
            <dl className="divide-y divide-unisa-border">
              {IMPORT_FIELDS.map((field) => (
                <div key={field} className="grid grid-cols-[150px_1fr] gap-3 px-6 py-2.5 text-[13px] max-[860px]:grid-cols-1 max-[860px]:gap-0.5 max-[860px]:px-4">
                  <dt>
                    <code className="rounded bg-unisa-canvas px-1.5 py-0.5 text-[12px] font-semibold text-unisa-accent">{IMPORT_COLUMN[field]}</code>
                  </dt>
                  <dd className="text-unisa-muted">{t(IMPORT_FIELD_HINT[field])}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      ) : null}

      {/* ---- Langkah 2: pemetaan ----------------------------------------------------------------- */}
      {sheet && mapping && !preview ? (
        <Panel className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-unisa-mint text-unisa-accent">
                <FileSpreadsheet className="size-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-semibold break-all">{sheet.fileName}</p>
                <p className="text-[13px] text-unisa-muted">
                  {t("{rows} baris data, {cols} kolom", { rows: number(sheet.rows.length), cols: number(sheet.headers.length) })}
                </p>
              </div>
            </div>
            <Button variant="ghost" onClick={reset}>
              {t("Ganti file")}</Button>
          </div>

          <div>
            <SectionTitle>{t("Cocokkan kolom file dengan data Kontak")}</SectionTitle>
            <p className="mb-4 text-[13.5px] text-unisa-muted">
              {t("Kolom sudah dicocokkan otomatis dari judulnya. Ubah bila ada yang salah, atau pilih")} <em>{t("Tidak dipakai")}</em>.
            </p>
            <div className="grid grid-cols-3 gap-x-5 gap-y-4 max-[1080px]:grid-cols-2 max-[640px]:grid-cols-1">
              {IMPORT_FIELDS.map((field) => (
                <MappingField
                  key={field}
                  field={field}
                  headers={sheet.headers}
                  sample={sheet.rows[0]?.cells}
                  value={mapping[field]}
                  onChange={(index) => setMapping({ ...mapping, [field]: index })}
                />
              ))}
            </div>
          </div>

          {errorNotice}
          <div className="flex flex-wrap items-center gap-3 border-t border-unisa-border pt-5">
            <Button size="lg" onClick={check} disabled={pending || mapping.phone === null}>
              {pending ? t("Memeriksa…") : t("Periksa {n} baris", { n: number(sheet.rows.length) })}
            </Button>
            {mapping.phone === null ? <span className="text-[13px] text-unisa-danger">{t("Pilih kolom Nomor WhatsApp dulu.")}</span> : null}
          </div>
        </Panel>
      ) : null}

      {/* ---- Langkah 3: pratinjau ---------------------------------------------------------------- */}
      {sheet && preview ? (
        <>
          <div className="grid grid-cols-4 gap-3 max-[860px]:grid-cols-2">
            <Count label={t("Kontak baru")} value={preview.toCreate.length} tone="green" note={t("Akan dibuat")} />
            <Count label={t("Sudah ada")} value={preview.existing.length} tone="gold" note={t("Nomor sudah tersimpan")} />
            <Count label={t("Ganda di file")} value={preview.duplicatesInFile.length} tone="muted" note={t("Hanya baris pertama dipakai")} />
            <Count label={t("Ditolak")} value={preview.rejected.length} tone="danger" note={t("Perlu diperbaiki di file")} />
          </div>

          <section className="overflow-hidden unisa-card">
            <div role="tablist" aria-label={t("Hasil pemeriksaan")} className="flex gap-1 overflow-x-auto border-b border-unisa-border px-4">
              {(
                [
                  ["baru", "Kontak baru", preview.toCreate.length],
                  ["ada", "Sudah ada", preview.existing.length],
                  ["ditolak", "Ditolak", preview.rejected.length],
                  ["duplikat", "Ganda di file", preview.duplicatesInFile.length],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => setTab(key)}
                  className={`-mb-px border-b-2 px-3 py-3 text-[13.5px] font-semibold whitespace-nowrap ${
                    tab === key ? "border-unisa-green text-unisa-accent" : "border-transparent text-unisa-muted hover:text-unisa-text"
                  }`}
                >
                  {t(label)} <span className="tabular-nums">({number(count)})</span>
                </button>
              ))}
            </div>
            <div role="tabpanel" className="px-2 pb-2">
              {tab === "baru" ? <PhoneTable rows={preview.toCreate} empty={t("Tidak ada Kontak baru di file ini.")} /> : null}
              {tab === "ada" ? <PhoneTable rows={preview.existing} existing empty={t("Tidak ada nomor yang sudah tersimpan.")} /> : null}
              {tab === "ditolak" ? (
                <RejectedTable rows={preview.rejected} cellsByLine={cellsByLine} phoneIndex={mapping?.phone ?? null} nameIndex={mapping?.name ?? null} />
              ) : null}
              {tab === "duplikat" ? (
                preview.duplicatesInFile.length === 0 ? (
                  <EmptyRow>{t("Tidak ada nomor ganda di file ini.")}</EmptyRow>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">{t("Baris")}</TableHead>
                        <TableHead>{t("Nomor")}</TableHead>
                        <TableHead>{t("Keterangan")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {preview.duplicatesInFile.slice(0, PREVIEW_LIMIT).map((d) => (
                        <TableRow key={d.line}>
                          <TableCell className="tabular-nums">{d.line}</TableCell>
                          <TableCell className="tabular-nums">{formatPhone(d.phoneE164)}</TableCell>
                          <TableCell className="text-unisa-muted">{t("Sama dengan baris {line}; dilewati.", { line: d.firstLine })}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )
              ) : null}
              <MoreRows
                total={
                  { baru: preview.toCreate.length, ada: preview.existing.length, ditolak: preview.rejected.length, duplikat: preview.duplicatesInFile.length }[tab]
                }
              />
            </div>
          </section>

          <Panel className="grid gap-5">
            {preview.existing.length > 0 ? (
              <fieldset className="grid gap-2.5">
                <legend className="mb-1 text-[15px] font-bold">{t("{n} nomor sudah ada di Kontak. Apa yang dilakukan?", { n: number(preview.existing.length) })}</legend>
                <Choice
                  checked={!updateExisting}
                  onChange={() => setUpdateExisting(false)}
                  title={t("Lewati")}
                  description={t("Kontak yang sudah ada tidak diubah.")}
                />
                <Choice
                  checked={updateExisting}
                  onChange={() => setUpdateExisting(true)}
                  title={t("Perbarui dengan data dari file")}
                  description={t("Kolom yang terisi di file menggantikan data lama; kolom kosong tidak menghapus data lama. Label ditambahkan.")}
                />
              </fieldset>
            ) : null}

            {preview.rejected.length > 0 ? (
              <div className="flex flex-wrap items-start gap-3 rounded-xl bg-unisa-danger-soft px-4 py-3 text-[13.5px]">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-unisa-danger" aria-hidden="true" />
                <p className="mr-auto min-w-[16rem] flex-1">
                  {t("{n} baris ditolak dan tidak akan disimpan. Unduh daftarnya, perbaiki, lalu impor lagi.", { n: number(preview.rejected.length) })}
                </p>
                <Button variant="outline" size="sm" onClick={() => downloadRejected(preview.rejected)}>
                  <Download aria-hidden="true" /> {t("Unduh baris ditolak")}</Button>
              </div>
            ) : null}

            {errorNotice}
            <SaveBar
              pending={pending}
              toSave={preview.toCreate.length + (updateExisting ? preview.existing.length : 0)}
              onSave={save}
              onBack={() => setPreview(null)}
            />
          </Panel>
        </>
      ) : null}
    </div>
  );
}

function MappingField({
  field,
  headers,
  sample,
  value,
  onChange,
}: {
  field: ImportField;
  headers: string[];
  sample: string[] | undefined;
  value: number | null;
  onChange: (index: number | null) => void;
}) {
  const t = useT();
  const id = `map-${field}`;
  const example = value !== null ? (sample?.[value] ?? "").trim() : "";
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {t(IMPORT_FIELD_LABEL[field])}
        {field === "phone" ? <span className="text-unisa-danger"> *</span> : null}
      </label>
      <NativeSelect id={id} value={value ?? ""} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
        <option value="">{t("Tidak dipakai")}</option>
        {headers.map((h, i) => (
          <option key={i} value={i}>
            {h || t("Kolom {n}", { n: i + 1 })}
          </option>
        ))}
      </NativeSelect>
      <p className="truncate text-[12px] text-unisa-muted" title={example}>
        {value === null ? t(IMPORT_FIELD_HINT[field]) : example ? t("Contoh: {value}", { value: example }) : t("Baris pertama kosong di kolom ini.")}
      </p>
    </div>
  );
}

function Choice({ checked, onChange, title, description }: { checked: boolean; onChange: () => void; title: string; description: string }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 transition-colors ${
        checked ? "border-unisa-green bg-unisa-mint" : "border-unisa-border hover:border-unisa-green/40"
      }`}
    >
      <input type="radio" name="duplicate" checked={checked} onChange={onChange} className="mt-1 accent-unisa-green" />
      <span className="grid gap-0.5">
        <span className="text-[14px] font-semibold">{title}</span>
        <span className="text-[13px] text-unisa-muted">{description}</span>
      </span>
    </label>
  );
}

function SaveBar({ pending, toSave, onSave, onBack }: { pending: boolean; toSave: number; onSave: () => void; onBack: () => void }) {
  const t = useT();
  const number = useFormat().number;
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-unisa-border pt-5">
      <Button size="lg" onClick={onSave} disabled={pending || toSave === 0}>
        <UserPlus aria-hidden="true" />
        {pending ? t("Menyimpan…") : toSave === 0 ? t("Tidak ada yang disimpan") : t("Simpan {n} Kontak", { n: number(toSave) })}
      </Button>
      <Button variant="ghost" size="lg" onClick={onBack} disabled={pending}>
        {t("Ubah pencocokan kolom")}</Button>
      <p className="w-full text-[12.5px] text-unisa-muted">{t("Semua baris disimpan sekaligus. Bila ada yang gagal, tidak ada yang tersimpan.")}</p>
    </div>
  );
}

function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-[13.5px] text-unisa-muted">{children}</p>;
}

function MoreRows({ total }: { total: number }) {
  const t = useT();
  const number = useFormat().number;
  if (total <= PREVIEW_LIMIT) return null;
  return (
    <p className="px-4 py-3 text-[12.5px] text-unisa-muted">
      {t("Menampilkan {n} dari {total} baris.", { n: PREVIEW_LIMIT, total: number(total) })}
    </p>
  );
}

function PhoneTable({ rows, existing = false, empty }: { rows: { line: number; phoneE164: string; name: string | null; existingName?: string }[]; existing?: boolean; empty: string }) {
  const t = useT();
  if (rows.length === 0) return <EmptyRow>{empty}</EmptyRow>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-24">{t("Baris")}</TableHead>
          <TableHead>{t("Nomor")}</TableHead>
          <TableHead>{t("Nama di file")}</TableHead>
          {existing ? <TableHead>{t("Nama tersimpan")}</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.slice(0, PREVIEW_LIMIT).map((r) => (
          <TableRow key={r.line}>
            <TableCell className="tabular-nums">{r.line}</TableCell>
            <TableCell className="tabular-nums">{formatPhone(r.phoneE164)}</TableCell>
            <TableCell>{r.name ?? <span className="text-unisa-muted">{t("Tanpa nama")}</span>}</TableCell>
            {existing ? <TableCell>{r.existingName || <span className="text-unisa-muted">{t("Tanpa nama")}</span>}</TableCell> : null}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function RejectedTable({
  rows,
  cellsByLine,
  phoneIndex,
  nameIndex,
}: {
  rows: { line: number; reasons: string[] }[];
  cellsByLine: Map<number, string[]>;
  phoneIndex: number | null;
  nameIndex: number | null;
}) {
  const t = useT();
  if (rows.length === 0) return <EmptyRow>{t("Semua baris lolos pemeriksaan.")}</EmptyRow>;
  const cell = (line: number, index: number | null) => (index === null ? "" : (cellsByLine.get(line)?.[index] ?? "").trim());
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-24">{t("Baris")}</TableHead>
          <TableHead>{t("Nomor / nama di file")}</TableHead>
          <TableHead>{t("Alasan")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.slice(0, PREVIEW_LIMIT).map((r) => (
          <TableRow key={r.line} className="align-top">
            <TableCell className="tabular-nums">{r.line}</TableCell>
            <TableCell className="whitespace-normal">
              <span className="block tabular-nums">{cell(r.line, phoneIndex) || <span className="text-unisa-muted">{t("(nomor kosong)")}</span>}</span>
              <span className="block text-[12.5px] text-unisa-muted">{cell(r.line, nameIndex)}</span>
            </TableCell>
            <TableCell className="whitespace-normal">
              <ul className="grid gap-1 text-[13px] text-unisa-danger">
                {r.reasons.map((reason) => (
                  <li key={reason}>{t(reason)}</li>
                ))}
              </ul>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
