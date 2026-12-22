import { createClient } from "@/lib/supabase/server";
import { dedupeSongs, fromRow } from "@/lib/song";

/** "Mais cantadas": primeiro o que mais tocou nas festas, depois o mais visto no YouTube. */
export async function GET() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("songs")
    .select("youtube_id, artist, title, thumbnail_url, duration_seconds")
    .order("play_count", { ascending: false })
    .order("view_count", { ascending: false })
    .limit(30);
  if (error) {
    console.error("songs/top", error);
    return Response.json({ error: "Não deu para carregar as músicas. Tente de novo." }, { status: 500 });
  }
  return Response.json({ songs: dedupeSongs((data ?? []).map(fromRow)).slice(0, 20) });
}
