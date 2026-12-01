"use client";

import { Fragment, useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Notice } from "@/components/notice";
import { setStudyProgramActive, type ActionResult } from "./actions";
import { StudyProgramDialog } from "./study-program-dialog";

export type StudyProgramRow = {
  id: string;
  name: string;
  level: string;
  faculty: string;
  isActive: boolean;
  contactCount: number;
  aiDescription: string;
};

export function StudyProgramsTable({ rows }: { rows: StudyProgramRow[] }) {
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  // Dikelompokkan per fakultas, urutan mengikuti data (sudah diurutkan server).
  const groups: [string, StudyProgramRow[]][] = [];
  for (const row of rows) {
    const faculty = row.faculty || "Tanpa fakultas";
    const group = groups.find(([name]) => name === faculty);
    if (group) group[1].push(row);
    else groups.push([faculty, [row]]);
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-unisa-border bg-white p-6 text-unisa-muted">
        Belum ada Program Studi. Tambahkan Program Studi UNISA agar bisa dipilih di data Kontak.
      </p>
    );
  }

  return (
    <section className="grid gap-3 rounded-2xl border border-unisa-border bg-white p-5" aria-label="Daftar Program Studi" aria-busy={pending}>
      {feedback ? <Notice tone={feedback.ok ? "success" : "error"}>{feedback.ok ? feedback.message : feedback.error}</Notice> : null}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Jenjang</TableHead>
              <TableHead>Program Studi</TableHead>
              <TableHead className="text-right">Kontak</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map(([faculty, items]) => (
              <Fragment key={faculty}>
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={5} className="pt-5 pb-2 text-[13px] font-bold text-unisa-green-dark">
                    {faculty}
                  </TableCell>
                </TableRow>
                {items.map((row) => (
                  <TableRow key={row.id} className={row.isActive ? undefined : "text-unisa-muted"}>
                    <TableCell className="w-20">
                      <span className="rounded-md bg-unisa-canvas px-2 py-1 text-xs font-bold">{row.level}</span>
                    </TableCell>
                    <TableCell>
                      <span className="font-semibold">{row.name}</span>
                      <span className={`block text-xs ${row.aiDescription.trim() ? "text-unisa-muted" : "text-[#8a6d14]"}`}>
                        {row.aiDescription.trim() ? "Ada deskripsi untuk AI" : "Belum ada deskripsi untuk AI"}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{row.contactCount.toLocaleString("id-ID")}</TableCell>
                    <TableCell>
                      <Badge variant={row.isActive ? "secondary" : "outline"}>{row.isActive ? "Aktif" : "Nonaktif"}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <StudyProgramDialog program={row} />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={pending}
                          onClick={() => {
                            setFeedback(null);
                            startTransition(async () => setFeedback(await setStudyProgramActive(row.id, !row.isActive)));
                          }}
                        >
                          {row.isActive ? "Nonaktifkan" : "Aktifkan"}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
