export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <div className="text-[26px] font-extrabold leading-none tracking-tight text-unisa-green-dark">UNISA</div>
          <div className="mt-1 text-[13px] font-semibold text-unisa-green">WhatsApp Hub</div>
        </div>
        <div className="rounded-[20px] border border-unisa-border bg-white p-7">{children}</div>
      </div>
    </main>
  );
}
