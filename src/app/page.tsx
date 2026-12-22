import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { signOut } from "./(conta)/actions";
import { FormMessage } from "@/components/FormMessage";

// Página feita na hora para cada pessoa (depende do login).
export const instant = false;

export default async function Home({ searchParams }: PageProps<"/">) {
  const user = await getCurrentUser();
  if (!user) redirect("/entrar");
  const params = await searchParams;

  return (
    <main className="page">
      <h1>Olá, {user.name || "cantor"}!</h1>
      {params.senha === "ok" && <FormMessage ok="Senha nova salva." />}
      {params.erro === "codigo" && <FormMessage error="O código tem 4 letras ou números. Confira na TV e tente de novo." />}

      <form action="/festa" method="get" className="stack">
        <div className="field">
          <label htmlFor="codigo">Código da festa</label>
          <input
            id="codigo"
            name="codigo"
            className="input input-code"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={4}
            required
          />
          <p className="hint">Está escrito na TV, perto do QR Code.</p>
        </div>
        <button type="submit" className="btn btn-primary">
          Entrar na festa
        </button>
      </form>

      <Link href="/tv" className="btn btn-secondary">
        Abrir a tela da TV
      </Link>
      <form action={signOut} className="link-row">
        <button type="submit" className="link-button">
          Sair da conta
        </button>
      </form>
    </main>
  );
}
