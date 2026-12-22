import { redirect } from "next/navigation";
import { getLanOrigin } from "@/lib/party/lan-origin";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { TvApp } from "./TvApp";

// Página feita na hora para cada pessoa (depende do login).
export const instant = false;

export default async function TvPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/tv");

  // Se o anfitrião já tem uma festa aberta, oferece continuar nela.
  const supabase = await createClient();
  const { data } = await supabase
    .from("parties")
    .select("code")
    .eq("host_id", user.id)
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return <TvApp hostName={user.name} openCode={data?.code ?? null} lanOrigin={await getLanOrigin()} />;
}
