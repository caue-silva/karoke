"use client";

import { useActionState } from "react";
import { updatePassword, type FormState } from "../actions";
import { FormMessage } from "@/components/FormMessage";
import { PasswordField } from "@/components/PasswordField";
import { SubmitButton } from "@/components/SubmitButton";

export function NewPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(updatePassword, {});
  return (
    <form action={action} className="stack">
      <FormMessage error={state.error} />
      <PasswordField label="Sua senha nova" autoComplete="new-password" hint="Pelo menos 6 letras ou números." />
      <SubmitButton waiting="Salvando...">Salvar a senha nova</SubmitButton>
    </form>
  );
}
