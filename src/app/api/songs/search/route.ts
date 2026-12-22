import { createClient } from "@/lib/supabase/server";
import { dedupeSongs, fromRow } from "@/lib/song";

export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json({ songs: [] });

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_songs", { q, max_results: 30 });
  if (error) {
    console.error("search_songs", error);
    return Response.json({ error: "A busca falhou. Tente de novo em instantes." }, { status: 500 });
  }
  return Response.json({ songs: dedupeSongs((data ?? []).map(fromRow)) });
}
