import { Suspense } from "react";
import { getCurrentUser } from "@/server/auth/current-user";
import { listInbox } from "@/server/inbox/queries";
import { systemClock } from "@/server/adapters/clock";
import { PageHeader } from "@/components/page-header";
import { InboxShell } from "./inbox-shell";
import { RealtimeRefresh } from "@/components/realtime-refresh";
import { getT } from "@/i18n/server";

export default async function InboxLayout({ children }: LayoutProps<"/inbox">) {
  const t = await getT();
  const user = await getCurrentUser();
  const isAdmin = user.role === "admin";
  const lists = await listInbox(user.id, isAdmin);
  return (
    <>
      <PageHeader title={t("Inbox")} description={t("Pesan WhatsApp dari Calon Mahasiswa dan Mahasiswa Baru. Ambil Percakapan dari antrian untuk membalas.")} />
      <RealtimeRefresh table="conversations" />
      <Suspense>
        <InboxShell lists={lists} now={systemClock.now().toISOString()} isAdmin={isAdmin}>
          {children}
        </InboxShell>
      </Suspense>
    </>
  );
}
