import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";

/** Judul halaman: tautan kembali (opsional), judul, keterangan, dan aksi utama di kanan. */
export function PageHeader({
  title,
  description,
  back,
  actions,
  meta,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
  meta?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <div className="mr-auto grid min-w-0 gap-1.5">
        {back ? (
          <Link href={back.href} className="w-fit text-[13px] font-semibold text-unisa-green-dark hover:underline">
            ← {back.label}
          </Link>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] leading-[1.15] font-bold tracking-[-0.02em] text-unisa-text max-[860px]:text-[24px]">{title}</h1>
          {meta}
        </div>
        {description ? <p className="max-w-[68ch] text-[14.5px] text-unisa-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
    </div>
  );
}

/** Kartu konten standar. */
export function Panel({ children, className = "", ...props }: { children: ReactNode; className?: string } & HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-2xl border border-unisa-border bg-white p-6 max-[860px]:p-4 ${className}`} {...props}>
      {children}
    </section>
  );
}
