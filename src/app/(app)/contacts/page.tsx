import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Plus, Search, Upload, UsersRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Notice } from "@/components/notice";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/native-select";
import { ConsentBadge } from "@/components/consent-badge";
import { PageHeader, Panel } from "@/components/page-header";
import { getCurrentUser } from "@/server/auth/current-user";
import { listLabels, listStudyPrograms, searchContacts, studyProgramLabel } from "@/server/contacts/queries";
import { CONSENT_LABEL, CONSENT_STATUSES, CONTACT_TYPE_LABEL, CONTACT_TYPES, formatPhone, type ContactType } from "@/domain/contacts";
import { CONTACTS_PAGE_SIZE, contactFiltersQuery, hasActiveFilter, pageCount, parseContactFilters } from "@/domain/contact-filters";

export const metadata: Metadata = { title: "Kontak — UNISA WhatsApp Hub" };

function FilterField({ label, htmlFor, children, className = "" }: { label: string; htmlFor: string; children: ReactNode; className?: string }) {
  return (
    <div className={`grid gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-xs font-semibold text-unisa-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
}

const TYPE_TABS: { value: ContactType | null; label: string }[] = [
  { value: null, label: "Semua" },
  ...CONTACT_TYPES.map((t) => ({ value: t, label: CONTACT_TYPE_LABEL[t] })),
];

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const user = await getCurrentUser();
  const params = await searchParams;
  const filters = parseContactFilters(params);
  const deleted = params.dihapus === "1";
  const [{ rows, total }, programs, labels] = await Promise.all([searchContacts(filters), listStudyPrograms(), listLabels()]);
  const labelName = new Map(labels.map((l) => [l.id, l.name]));
  const pages = pageCount(total);
  const filtered = hasActiveFilter(filters);
  const firstRow = (filters.page - 1) * CONTACTS_PAGE_SIZE + 1;
  const otherFilters = Boolean(filters.q || filters.studyProgramId || filters.cohortYear || filters.labelId || filters.consentStatus);

  return (
    <>
      <PageHeader
        title="Kontak"
        description="Calon Mahasiswa dan Mahasiswa Baru yang bisa dihubungi lewat WhatsApp UNISA."
        actions={
          <>
            {user.role === "admin" ? (
              <Link href="/contacts/import" className={buttonVariants({ size: "lg", variant: "outline" })}>
                <Upload aria-hidden="true" /> Impor
              </Link>
            ) : null}
            <Link href="/contacts/new" className={buttonVariants({ size: "lg" })}>
              <Plus aria-hidden="true" /> Tambah Kontak
            </Link>
          </>
        }
      />
      {deleted ? <Notice tone="success">Kontak dan semua datanya sudah dihapus permanen.</Notice> : null}

      <nav aria-label="Jenis Kontak" className="-mb-2 flex gap-1 overflow-x-auto border-b border-unisa-border">
        {TYPE_TABS.map((tab) => {
          const active = filters.contactType === tab.value;
          return (
            <Link
              key={tab.label}
              href={`/contacts${contactFiltersQuery({ ...filters, contactType: tab.value }, 1)}`}
              aria-current={active ? "page" : undefined}
              className={`-mb-px border-b-2 px-3.5 pb-3 pt-1 text-[14px] font-semibold whitespace-nowrap transition-colors ${
                active ? "border-unisa-green text-unisa-green-dark" : "border-transparent text-unisa-muted hover:text-unisa-text"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <Panel className="p-5" role="search" aria-label="Cari dan saring Kontak">
        <form method="get" action="/contacts" className="grid grid-cols-[minmax(220px,2fr)_repeat(4,minmax(0,1fr))_auto] items-end gap-3 max-[1180px]:grid-cols-2">
          {filters.contactType ? <input type="hidden" name="jenis" value={filters.contactType} /> : null}
          <FilterField label="Cari" htmlFor="q" className="max-[1180px]:col-span-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-unisa-muted" aria-hidden="true" />
              <input
                id="q"
                name="q"
                type="search"
                defaultValue={filters.q}
                placeholder="Nama atau nomor"
                maxLength={100}
                className="h-10 w-full rounded-lg border border-input bg-white pr-3 pl-9 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </div>
          </FilterField>
          <FilterField label="Program Studi" htmlFor="f-prodi">
            <NativeSelect id="f-prodi" name="prodi" defaultValue={filters.studyProgramId ?? ""}>
              <option value="">Semua</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.isActive ? studyProgramLabel(p) : `${studyProgramLabel(p)} (nonaktif)`}
                </option>
              ))}
            </NativeSelect>
          </FilterField>
          <FilterField label="Angkatan" htmlFor="f-angkatan">
            <input
              id="f-angkatan"
              name="angkatan"
              type="number"
              inputMode="numeric"
              min={2000}
              max={2100}
              defaultValue={filters.cohortYear ?? ""}
              placeholder="Semua"
              className="h-10 w-full rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </FilterField>
          <FilterField label="Label" htmlFor="f-label">
            <NativeSelect id="f-label" name="label" defaultValue={filters.labelId ?? ""}>
              <option value="">Semua</option>
              {labels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </NativeSelect>
          </FilterField>
          <FilterField label="Persetujuan" htmlFor="f-persetujuan">
            <NativeSelect id="f-persetujuan" name="persetujuan" defaultValue={filters.consentStatus ?? ""}>
              <option value="">Semua</option>
              {CONSENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {CONSENT_LABEL[s]}
                </option>
              ))}
            </NativeSelect>
          </FilterField>
          <div className="flex gap-2 max-[1180px]:col-span-2">
            <button type="submit" className={buttonVariants({ size: "lg", className: "max-[1180px]:flex-1" })}>
              Terapkan
            </button>
            {otherFilters ? (
              <Link
                href={`/contacts${contactFiltersQuery({ ...filters, q: "", studyProgramId: null, cohortYear: null, labelId: null, consentStatus: null }, 1)}`}
                className={buttonVariants({ size: "lg", variant: "outline" })}
              >
                Hapus filter
              </Link>
            ) : null}
          </div>
        </form>
      </Panel>

      <Panel className="grid gap-4 p-5" aria-label="Daftar Kontak">
        {rows.length === 0 ? (
          <div className="grid justify-items-center gap-3 py-12 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-unisa-mint text-unisa-green-dark" aria-hidden="true">
              <UsersRound size={26} />
            </span>
            {filtered ? (
              <>
                <p className="text-[17px] font-bold">Tidak ada Kontak yang cocok.</p>
                <p className="max-w-[46ch] text-unisa-muted">Coba kata kunci lain atau longgarkan filter.</p>
                <Link href="/contacts" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Hapus semua filter
                </Link>
              </>
            ) : filters.page > 1 ? (
              <>
                <p className="text-[17px] font-bold">Halaman ini kosong.</p>
                <Link href="/contacts" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Ke halaman pertama
                </Link>
              </>
            ) : (
              <>
                <p className="text-[17px] font-bold">Belum ada Kontak.</p>
                <p className="max-w-[46ch] text-unisa-muted">
                  Tambahkan Calon Mahasiswa atau Mahasiswa Baru satu per satu, lengkap dengan Program Studi, Angkatan, dan Persetujuannya.
                </p>
                <Link href="/contacts/new" className={buttonVariants({ size: "lg" })}>
                  <Plus aria-hidden="true" /> Tambah Kontak
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            <p className="text-[13px] text-unisa-muted" aria-live="polite">
              <span className="font-semibold text-unisa-text">{total.toLocaleString("id-ID")} Kontak</span>
              {filtered ? " cocok" : ""}, menampilkan {firstRow.toLocaleString("id-ID")}–{(firstRow + rows.length - 1).toLocaleString("id-ID")}
            </p>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Kontak</TableHead>
                  <TableHead>Jenis</TableHead>
                  <TableHead>Program Studi</TableHead>
                  <TableHead>Angkatan</TableHead>
                  <TableHead>Label</TableHead>
                  <TableHead>Persetujuan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} className="group relative">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-unisa-mint text-[12.5px] font-bold text-unisa-green-dark" aria-hidden="true">
                          {initials(row.name)}
                        </span>
                        <div className="grid">
                          {/* Tautan diregangkan menutupi seluruh baris, jadi seluruh baris bisa diklik. */}
                          <Link href={`/contacts/${row.id}`} className="font-semibold text-unisa-text after:absolute after:inset-0 group-hover:text-unisa-green-dark">
                            {row.name || "Tanpa nama"}
                          </Link>
                          <span className="text-[12.5px] text-unisa-muted tabular-nums">{formatPhone(row.phoneE164)}</span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{CONTACT_TYPE_LABEL[row.contactType]}</TableCell>
                    <TableCell>{row.studyProgram ?? <span className="text-unisa-muted">Belum dipilih</span>}</TableCell>
                    <TableCell className="tabular-nums">{row.cohortYear ?? <span className="text-unisa-muted">—</span>}</TableCell>
                    <TableCell>
                      <div className="flex max-w-52 flex-wrap gap-1">
                        {row.labelIds.length === 0 ? (
                          <span className="text-unisa-muted">—</span>
                        ) : (
                          row.labelIds.map((id) => (
                            <span key={id} className="rounded-full border border-unisa-border bg-unisa-canvas px-2 py-0.5 text-xs font-medium">
                              {labelName.get(id) ?? "Label"}
                            </span>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ConsentBadge status={row.consentStatus} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {pages > 1 ? (
              <nav className="flex flex-wrap items-center justify-between gap-3 border-t border-unisa-border pt-4" aria-label="Halaman">
                <span className="text-[13px] text-unisa-muted">
                  Halaman {filters.page} dari {pages}
                </span>
                <div className="flex gap-2">
                  {filters.page > 1 ? (
                    <Link href={`/contacts${contactFiltersQuery(filters, filters.page - 1)}`} className={buttonVariants({ variant: "outline" })}>
                      Sebelumnya
                    </Link>
                  ) : null}
                  {filters.page < pages ? (
                    <Link href={`/contacts${contactFiltersQuery(filters, filters.page + 1)}`} className={buttonVariants({ variant: "outline" })}>
                      Berikutnya
                    </Link>
                  ) : null}
                </div>
              </nav>
            ) : null}
          </>
        )}
      </Panel>
    </>
  );
}
