import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { NewsForm } from "./NewsForm";

// Página feita na hora para cada pessoa (depende do login).
export const instant = false;

export default async function ContaPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar?next=/conta");
  const supabase = await createClient();
  const { data } = await supabase.from("news_consent").select("accepted").eq("user_id", user.id).maybeSingle();

  return (
    <main className="page">
      <h1>Minha conta</h1>
      <p className="now-playing">
        <strong>{user.name}</strong>
        <br />
        {user.email}
      </p>
      <NewsForm accepted={data?.accepted ?? false} />
      <Link href="/" className="btn btn-primary">
        Voltar para o início
      </Link>
      <form action={signOut} className="link-row">
        <button type="submit" className="link-button">
          Sair da conta
        </button>
      </form>
    </main>
  );
}
