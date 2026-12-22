"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type FormState } from "../actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";

export function ResetForm() {
  const [state, action] = useActionState<FormState, FormData>(requestPasswordReset, {});

  if (state.ok) {
    return (
      <div className="stack">
        <FormMessage ok={state.ok} />
        <Link href="/entrar" className="btn btn-primary">
          Voltar para a tela de entrar
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="stack">
      <p>Escreva o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.</p>
      <FormMessage error={state.error} />
      <div className="field">
        <label htmlFor="email">Seu e-mail</label>
        <input
          id="email"
          name="email"
          type="email"
          className="input"
          autoComplete="email"
          inputMode="email"
          defaultValue={state.email}
          required
        />
      </div>
      <SubmitButton waiting="Enviando...">Enviar o link por e-mail</SubmitButton>
      <Link href="/entrar" className="btn btn-secondary">
        Voltar
      </Link>
    </form>
  );
}
