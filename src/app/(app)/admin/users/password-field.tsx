"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/domain/users";
import { useT } from "@/i18n/client";

/** Kolom password yang bisa ditampilkan, agar Admin yakin password yang diberikan ke pengguna benar. */
export function PasswordField({ id, name = "password", value, onChange, label }: { id: string; name?: string; value?: string; onChange?: (v: string) => void; label: string }) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required
        minLength={PASSWORD_MIN}
        maxLength={PASSWORD_MAX}
        autoComplete="new-password"
        className="pr-11"
        aria-describedby={`${id}-hint`}
        {...(onChange ? { value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value) } : {})}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-md text-unisa-muted hover:text-unisa-accent"
        aria-label={visible ? t("Sembunyikan {label}", { label }) : t("Tampilkan {label}", { label })}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}
