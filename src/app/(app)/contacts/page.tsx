import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/native-select";
import { ConsentBadge } from "@/components/consent-badge";
import { getCurrentUser } from "@/server/auth/current-user";
import { listLabels, listStudyPrograms, searchContacts, studyProgramLabel } from "@/server/contacts/queries";
import { CONSENT_LABEL, CONSENT_STATUSES, CONTACT_TYPE_LABEL, CONTACT_TYPES, formatPhone } from "@/domain/contacts";
import { CONTACTS_PAGE_SIZE, contactFiltersQuery, hasActiveFilter, pageCount, parseContactFilters } from "@/domain/contact-filters";

export const metadata: Metadata = { title: "Kontak — UNISA WhatsApp Hub" };

function FilterField({ label, htmlFor, children }: { label: string; htmlFor: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={htmlFor} className="text-xs font-semibold text-unisa-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  await getCurrentUser();
  const filters = parseContactFilters(await searchParams);
  const [{ rows, total }, programs, labels] = await Promise.all([searchContacts(filters), listStudyPrograms(), listLabels()]);
  const labelName = new Map(labels.map((l) => [l.id, l.name]));
  const pages = pageCount(total);
  const filtered = hasActiveFilter(filters);
  const firstRow = (filters.page - 1) * CONTACTS_PAGE_SIZE + 1;

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-bold tracking-tight">Kontak</h1>
          <p className="text-unisa-muted">Calon Mahasiswa dan Mahasiswa Baru yang bisa dihubungi lewat WhatsApp.</p>
        </div>
        <Link href="/contacts/new" className={buttonVariants({ size: "lg" })}>
          <Plus aria-hidden="true" /> Tambah Kontak
        </Link>
      </div>

      <form method="get" action="/contacts" className="grid gap-3 rounded-[20px] border border-unisa-border bg-white p-5" role="search" aria-label="Cari dan saring Kontak">
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-unisa-muted" aria-hidden="true" />
            <label htmlFor="q" className="sr-only">
              Cari nama atau nomor
            </label>
            <Input id="q" name="q" type="search" defaultValue={filters.q} placeholder="Cari nama atau nomor" className="h-9 pl-8" maxLength={100} />
          </div>
          <button type="submit" className={buttonVariants({ size: "lg" })}>
            Cari
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <FilterField label="Jenis" htmlFor="f-jenis">
            <NativeSelect id="f-jenis" name="jenis" defaultValue={filters.contactType ?? ""}>
              <option value="">Semua</option>
              {CONTACT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {CONTACT_TYPE_LABEL[t]}
                </option>
              ))}
            </NativeSelect>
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
            <Input id="f-angkatan" name="angkatan" type="number" inputMode="numeric" min={2000} max={2100} defaultValue={filters.cohortYear ?? ""} placeholder="Semua" className="h-9" />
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
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" className={buttonVariants({ variant: "outline" })}>
            Terapkan filter
          </button>
          {filtered ? (
            <Link href="/contacts" className={buttonVariants({ variant: "ghost" })}>
              Hapus filter
            </Link>
          ) : null}
        </div>
      </form>

      <section className="grid gap-3 rounded-[20px] border border-unisa-border bg-white p-5" aria-label="Daftar Kontak">
        {rows.length === 0 ? (
          <div className="grid justify-items-start gap-2 py-4">
            {filtered ? (
              <>
                <p className="font-semibold">Tidak ada Kontak yang cocok.</p>
                <p className="text-unisa-muted">Ubah kata kunci atau filter, atau hapus semua filter.</p>
                <Link href="/contacts" className={buttonVariants({ variant: "outline" })}>
                  Hapus filter
                </Link>
              </>
            ) : filters.page > 1 ? (
              <>
                <p className="font-semibold">Halaman ini kosong.</p>
                <Link href="/contacts" className={buttonVariants({ variant: "outline" })}>
                  Ke halaman pertama
                </Link>
              </>
            ) : (
              <>
                <p className="font-semibold">Belum ada Kontak.</p>
                <p className="max-w-prose text-unisa-muted">Tambahkan Calon Mahasiswa atau Mahasiswa Baru satu per satu, lengkap dengan Program Studi, Angkatan, dan Persetujuannya.</p>
                <Link href="/contacts/new" className={buttonVariants()}>
                  Tambah Kontak
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            <p className="text-[13px] text-unisa-muted" aria-live="polite">
              {total.toLocaleString("id-ID")} Kontak{filtered ? " cocok" : ""}, menampilkan {firstRow.toLocaleString("id-ID")}–{(firstRow + rows.length - 1).toLocaleString("id-ID")}
            </p>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama</TableHead>
                    <TableHead>Nomor</TableHead>
                    <TableHead>Jenis</TableHead>
                    <TableHead>Program Studi</TableHead>
                    <TableHead>Angkatan</TableHead>
                    <TableHead>Label</TableHead>
                    <TableHead>Persetujuan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell className="font-semibold">
                        <Link href={`/contacts/${row.id}`} className="text-unisa-green-dark hover:underline">
                          {row.name || "Tanpa nama"}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular-nums">{formatPhone(row.phoneE164)}</TableCell>
                      <TableCell>{CONTACT_TYPE_LABEL[row.contactType]}</TableCell>
                      <TableCell>{row.studyProgram ?? "—"}</TableCell>
                      <TableCell className="tabular-nums">{row.cohortYear ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex max-w-56 flex-wrap gap-1">
                          {row.labelIds.length === 0
                            ? "—"
                            : row.labelIds.map((id) => (
                                <span key={id} className="rounded-full bg-unisa-mint px-2 py-0.5 text-xs font-medium text-unisa-green-dark">
                                  {labelName.get(id) ?? "Label"}
                                </span>
                              ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ConsentBadge status={row.consentStatus} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {pages > 1 ? (
              <nav className="flex flex-wrap items-center justify-between gap-3 pt-1" aria-label="Halaman">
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
      </section>
    </>
  );
}
