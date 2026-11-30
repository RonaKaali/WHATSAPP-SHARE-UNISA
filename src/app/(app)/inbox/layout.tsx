import { getCurrentUser } from "@/server/auth/current-user";
import { listConversations } from "@/server/inbox/queries";
import { systemClock } from "@/server/adapters/clock";
import { PageHeader } from "@/components/page-header";
import { InboxShell } from "./inbox-shell";

export default async function InboxLayout({ children }: LayoutProps<"/inbox">) {
  const user = await getCurrentUser();
  const conversations = await listConversations();
  return (
    <>
      <PageHeader title="Inbox" description="Pesan WhatsApp dari Calon Mahasiswa dan Mahasiswa Baru, terbaru di atas." />
      <InboxShell conversations={conversations} now={systemClock.now().toISOString()} isAdmin={user.role === "admin"}>
        {children}
      </InboxShell>
    </>
  );
}
