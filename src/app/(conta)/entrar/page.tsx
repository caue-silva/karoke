import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

// Página feita na hora para cada pessoa (depende do login).
export const instant = false;

export default async function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";
  if (await getCurrentUser()) redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
  const notice =
    params.erro === "link" ? "Esse link não vale mais. Entre com e-mail e senha ou peça um link novo." : undefined;

  return (
    <main className="page">
      <h1>Entrar na sua conta</h1>
      <LoginForm next={next} notice={notice} />
    </main>
  );
}
