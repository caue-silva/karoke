import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { NewPasswordForm } from "./NewPasswordForm";

// Página feita na hora para cada pessoa (depende do login).
export const instant = false;

export default async function NovaSenhaPage() {
  if (!(await getCurrentUser())) redirect("/entrar?erro=link");
  return (
    <main className="page">
      <h1>Criar senha nova</h1>
      <NewPasswordForm />
    </main>
  );
}
