"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/FormMessage";
import { setNews, type FormState } from "../actions";

export function NewsForm({ accepted }: { accepted: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setNews, {});
  return (
    <form action={action} className="stack">
      <h2>Novidades por e-mail</h2>
      <FormMessage error={state.error} ok={state.ok} />
      {!state.ok && <p>{accepted ? "Você recebe nossas novidades." : "Você não recebe nossas novidades."}</p>}
      <input type="hidden" name="accept" value={accepted ? "no" : "yes"} />
      <button type="submit" className="btn btn-secondary" disabled={pending}>
        {pending ? "Salvando..." : accepted ? "Parar de receber" : "Quero receber novidades por e-mail"}
      </button>
    </form>
  );
}
