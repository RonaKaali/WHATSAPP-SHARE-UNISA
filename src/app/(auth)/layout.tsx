import { Brand } from "@/components/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <Brand size="large" />
        </div>
        <div className="rounded-[20px] border border-unisa-border bg-white p-7">{children}</div>
      </div>
    </main>
  );
}
