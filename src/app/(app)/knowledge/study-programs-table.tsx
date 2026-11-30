"use client";

import { useState, useTransition } from "react";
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
};

export function StudyProgramsTable({ rows }: { rows: StudyProgramRow[] }) {
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  if (rows.length === 0) {
    return (
      <p className="rounded-[20px] border border-unisa-border bg-white p-6 text-unisa-muted">
        Belum ada Program Studi. Tambahkan Program Studi UNISA agar bisa dipilih di data Kontak.
      </p>
    );
  }

  return (
    <section className="grid gap-3 rounded-[20px] border border-unisa-border bg-white p-5" aria-label="Daftar Program Studi" aria-busy={pending}>
      {feedback ? <Notice tone={feedback.ok ? "success" : "error"}>{feedback.ok ? feedback.message : feedback.error}</Notice> : null}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Jenjang</TableHead>
              <TableHead>Program Studi</TableHead>
              <TableHead>Fakultas</TableHead>
              <TableHead className="text-right">Kontak</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id} className={row.isActive ? undefined : "text-unisa-muted"}>
                <TableCell className="w-16 font-semibold">{row.level}</TableCell>
                <TableCell className="font-semibold">{row.name}</TableCell>
                <TableCell>{row.faculty || "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{row.contactCount.toLocaleString("id-ID")}</TableCell>
                <TableCell>
                  <Badge variant={row.isActive ? "secondary" : "outline"}>{row.isActive ? "Aktif" : "Nonaktif"}</Badge>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-2">
                    <StudyProgramDialog program={row} />
                    <Button
                      size="sm"
                      variant={row.isActive ? "outline" : "default"}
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
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
