import { CONSENT_STATUSES, CONTACT_TYPES, isUuid, MIN_COHORT_YEAR, type ConsentStatus, type ContactType } from "./contacts";

export const CONTACTS_PAGE_SIZE = 25;
const QUERY_MAX = 100;

export type ContactFilters = {
  q: string;
  contactType: ContactType | null;
  studyProgramId: string | null;
  cohortYear: number | null;
  labelId: string | null;
  consentStatus: ConsentStatus | null;
  page: number;
};

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function oneOf<T extends string>(list: readonly T[], value: string): T | null {
  return (list as readonly string[]).includes(value) ? (value as T) : null;
}

/** Nama parameter URL berbahasa Indonesia, agar tautan yang dibagikan mudah dibaca. Nilai tak valid diabaikan. */
export function parseContactFilters(params: SearchParams): ContactFilters {
  const year = first(params.angkatan);
  const page = first(params.hal);
  const programId = first(params.prodi);
  const labelId = first(params.label);
  return {
    q: first(params.q).slice(0, QUERY_MAX),
    contactType: oneOf(CONTACT_TYPES, first(params.jenis)),
    studyProgramId: isUuid(programId) ? programId : null,
    cohortYear: /^\d{4}$/.test(year) && Number(year) >= MIN_COHORT_YEAR ? Number(year) : null,
    labelId: isUuid(labelId) ? labelId : null,
    consentStatus: oneOf(CONSENT_STATUSES, first(params.persetujuan)),
    page: /^\d+$/.test(page) && Number(page) >= 1 ? Number(page) : 1,
  };
}

export function contactFiltersQuery(filters: ContactFilters, page: number): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.contactType) params.set("jenis", filters.contactType);
  if (filters.studyProgramId) params.set("prodi", filters.studyProgramId);
  if (filters.cohortYear) params.set("angkatan", String(filters.cohortYear));
  if (filters.labelId) params.set("label", filters.labelId);
  if (filters.consentStatus) params.set("persetujuan", filters.consentStatus);
  if (page > 1) params.set("hal", String(page));
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function hasActiveFilter(filters: ContactFilters): boolean {
  return Boolean(filters.q || filters.contactType || filters.studyProgramId || filters.cohortYear || filters.labelId || filters.consentStatus);
}

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / CONTACTS_PAGE_SIZE));
}
