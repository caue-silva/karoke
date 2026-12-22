"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signIn, type FormState } from "../actions";
import { FormMessage } from "@/components/FormMessage";
import { PasswordField } from "@/components/PasswordField";
import { SubmitButton } from "@/components/SubmitButton";

export function LoginForm({ next, notice }: { next: string; notice?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      {!state.error && notice && <FormMessage error={notice} />}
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
      <PasswordField label="Sua senha" autoComplete="current-password" />
      <SubmitButton waiting="Entrando...">Entrar</SubmitButton>
      <Link href={`/criar-conta?next=${encodeURIComponent(next)}`} className="btn btn-secondary">
        Criar minha conta
      </Link>
      <p className="link-row">
        <Link href="/esqueci-senha">Esqueci minha senha</Link>
      </p>
    </form>
  );
}
