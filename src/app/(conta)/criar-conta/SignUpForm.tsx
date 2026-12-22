"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signUp, type FormState } from "../actions";
import { FormMessage } from "@/components/FormMessage";
import { PasswordField } from "@/components/PasswordField";
import { SubmitButton } from "@/components/SubmitButton";

export function SignUpForm({ next }: { next: string }) {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});

  if (state.ok) {
    return (
      <div className="stack">
        <FormMessage ok={state.ok} />
        <Link href="/entrar" className="btn btn-primary">
          Ir para a tela de entrar
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <FormMessage error={state.error} />
      <div className="field">
        <label htmlFor="name">Seu nome</label>
        <input
          id="name"
          name="name"
          className="input"
          autoComplete="given-name"
          maxLength={40}
          defaultValue={state.name}
          required
        />
        <p className="hint">É o nome que aparece na TV.</p>
      </div>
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
      <PasswordField label="Crie uma senha" autoComplete="new-password" hint="Pelo menos 6 letras ou números." />
      <div className="field">
        <label className="check">
          <input type="checkbox" name="news" value="yes" defaultChecked={state.news ?? false} />
          Quero receber novidades por e-mail
        </label>
        <p className="hint">Você escolhe. Dá para parar quando quiser, em &quot;Minha conta&quot;.</p>
      </div>
      <SubmitButton waiting="Criando...">Criar minha conta</SubmitButton>
      <Link href={`/entrar?next=${encodeURIComponent(next)}`} className="btn btn-secondary">
        Já tenho conta
      </Link>
    </form>
  );
}
