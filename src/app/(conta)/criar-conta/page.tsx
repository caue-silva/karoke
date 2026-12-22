import { SignUpForm } from "./SignUpForm";

// Página feita na hora para cada pessoa (depende do login).
export const instant = false;

export default async function CriarContaPage({ searchParams }: PageProps<"/criar-conta">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";
  return (
    <main className="page">
      <h1>Criar sua conta</h1>
      <SignUpForm next={next} />
    </main>
  );
}
