import { syncCatalog } from "@/lib/catalog/import";
import { createAdminClient } from "@/lib/supabase/admin";

// Roda todo dia de madrugada; cada canal só é relido quando faz 7 dias da última vez.
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const logs: string[] = [];
  const result = await syncCatalog({ onlyDue: true, timeLimitMs: 250_000, log: (m) => logs.push(m) });

  // Festas com mais de 7 dias são apagadas (fila, convidados e, na Fase 4, as notas).
  const { data: removedParties } = await createAdminClient().rpc("cleanup_old_parties");
  logs.push(`Festas antigas apagadas: ${removedParties ?? 0}`);

  console.log(logs.join("\n"));
  return Response.json({ ...result, removedParties });
}
