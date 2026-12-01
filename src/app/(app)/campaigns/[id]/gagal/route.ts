import { getCurrentUser } from "@/server/auth/current-user";
import { getCampaignMonitor, listFailedRecipients } from "@/server/campaigns/queries";
import { isUuid } from "@/domain/contacts";
import { csvDocument } from "@/domain/contact-import";
import { recipientErrorLabel } from "@/domain/campaign-send";

const dateTime = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "short", timeStyle: "short" });

/** Unduh daftar penerima yang gagal (CSV untuk Excel). `?alasan=<kode>` membatasi ke satu alasan. */
export async function GET(request: Request, ctx: RouteContext<"/campaigns/[id]/gagal">) {
  const user = await getCurrentUser();
  if (user.role !== "admin") return new Response("Hanya Admin yang bisa mengunduh daftar ini.", { status: 403 });
  const { id } = await ctx.params;
  if (!isUuid(id)) return new Response("Kampanye tidak ditemukan.", { status: 404 });
  const campaign = await getCampaignMonitor(id);
  if (!campaign) return new Response("Kampanye tidak ditemukan.", { status: 404 });

  const code = new URL(request.url).searchParams.get("alasan");
  const rows = await listFailedRecipients(id, { code, limit: 50_000 });
  const csv = csvDocument([
    ["nama", "nomor", "alasan", "kode", "bisa_dikirim_ulang", "waktu_gagal_wib"],
    ...rows.map((r) => [r.name, r.phoneE164, recipientErrorLabel(r.errorCode), r.errorCode ?? "", r.retryable ? "ya" : "tidak", r.failedAt ? dateTime.format(new Date(r.failedAt)) : ""]),
  ]);
  const slug = campaign.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "kampanye";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gagal-${slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
