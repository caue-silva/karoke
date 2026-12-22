import { redirect } from "next/navigation";

export const instant = false;

/** Recebe o código digitado na tela inicial e leva para a festa. */
export default async function FestaPorCodigo({ searchParams }: PageProps<"/festa">) {
  const params = await searchParams;
  const code = String(params.codigo ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4);
  redirect(code.length === 4 ? `/festa/${code}` : "/?erro=codigo");
}
