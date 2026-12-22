import Link from "next/link";
import { redirect } from "next/navigation";
import { partyErrorMessage } from "@/lib/party/errors";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { GuestApp } from "./GuestApp";

// Página feita na hora para cada pessoa (depende do login).
export const instant = false;

export default async function FestaPage({ params }: PageProps<"/festa/[code]">) {
  const { code: raw } = await params;
  const code = raw.toUpperCase();
  const user = await getCurrentUser();
  if (!user) redirect(`/entrar?next=${encodeURIComponent(`/festa/${code}`)}`);

  const supabase = await createClient();
  const { data: partyId, error } = await supabase.rpc("join_party", { p_code: code });

  if (error || !partyId) {
    return (
      <main className="page">
        <h1>Festa {code}</h1>
        <p className="msg msg-error">{partyErrorMessage(error)}</p>
        <Link href="/" className="btn btn-primary">
          Digitar outro código
        </Link>
      </main>
    );
  }

  const { data: party } = await supabase.from("parties").select("host_id").eq("id", partyId).single();

  return (
    <GuestApp
      partyId={partyId as string}
      code={code}
      me={{ id: user.id, name: user.name }}
      isHost={party?.host_id === user.id}
    />
  );
}
