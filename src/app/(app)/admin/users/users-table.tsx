"use client";

import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ROLE_LABEL, type Role } from "@/domain/users";
import { changeRole, setActive, type ActionResult } from "./actions";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  isMe: boolean;
};

const dateFormat = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "medium" });

export function UsersTable({ rows }: { rows: UserRow[] }) {
  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>) {
    setFeedback(null);
    startTransition(async () => setFeedback(await action()));
  }

  if (rows.length === 0) {
    return <p className="rounded-[20px] border border-unisa-border bg-white p-6 text-unisa-muted">Belum ada pengguna. Undang pengguna pertama.</p>;
  }

  return (
    <section className="grid gap-3 rounded-[20px] border border-unisa-border bg-white p-5" aria-label="Daftar pengguna" aria-busy={pending}>
      {feedback ? (
        <p role={feedback.ok ? "status" : "alert"} className={`rounded-[10px] border px-3.5 py-2.5 text-[13px] ${feedback.ok ? "border-unisa-border-mint bg-unisa-mint text-unisa-green-dark" : "border-orange-200 bg-orange-50 text-unisa-danger"}`}>
          {feedback.ok ? feedback.message : feedback.error}
        </p>
      ) : null}
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nama</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Peran</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Dibuat</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-semibold">
                  {row.name || "—"}
                  {row.isMe ? <span className="ml-2 text-xs font-medium text-unisa-muted">(Anda)</span> : null}
                </TableCell>
                <TableCell>{row.email}</TableCell>
                <TableCell>
                  {row.isMe ? (
                    ROLE_LABEL[row.role]
                  ) : (
                    <Select
                      items={ROLE_LABEL}
                      value={row.role}
                      disabled={pending}
                      onValueChange={(value) => {
                        if (value === "admin" || value === "cs") run(() => changeRole(row.id, value));
                      }}
                    >
                      <SelectTrigger size="sm" aria-label={`Peran ${row.name}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="cs">Staf CS</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={row.isActive ? "secondary" : "outline"}>{row.isActive ? "Aktif" : "Nonaktif"}</Badge>
                </TableCell>
                <TableCell>{dateFormat.format(new Date(row.createdAt))}</TableCell>
                <TableCell className="text-right">
                  {row.isMe ? (
                    <span className="text-xs text-unisa-muted">Tidak bisa mengubah akun sendiri</span>
                  ) : (
                    <Button
                      size="sm"
                      variant={row.isActive ? "outline" : "default"}
                      disabled={pending}
                      onClick={() => run(() => setActive(row.id, !row.isActive))}
                    >
                      {row.isActive ? "Nonaktifkan" : "Aktifkan"}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
