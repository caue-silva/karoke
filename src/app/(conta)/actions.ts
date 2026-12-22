"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { authErrorMessage } from "@/lib/auth-messages";
import { partyErrorMessage } from "@/lib/party/errors";

export type FormState = { error?: string; ok?: string; email?: string; name?: string; news?: boolean };

const MIN_PASSWORD = 6;

function text(formData: FormData, key: string) {
  return String(formData.get(key) ?? "").trim();
}

/** Só aceita caminhos internos, para não mandar ninguém para outro site. */
function safeNext(value: string) {
  return value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

async function siteOrigin() {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  if (!email || !password) {
    return { error: "Preencha o e-mail e a senha para entrar.", email };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: authErrorMessage(error.code), email };
  redirect(safeNext(text(formData, "next")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData, "name").slice(0, 40);
  const email = text(formData, "email");
  const password = String(formData.get("password") ?? "");
  const news = formData.get("news") === "yes";
  if (!name) return { error: "Escreva seu nome para todo mundo saber quem está cantando.", name, email, news };
  if (!email) return { error: "Escreva seu e-mail para criar a conta.", name, email, news };
  if (password.length < MIN_PASSWORD) {
    return { error: authErrorMessage("weak_password"), name, email, news };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // O banco guarda a autorização e a data quando "news" vale "yes".
      data: { name, news: news ? "yes" : "no" },
      emailRedirectTo: `${await siteOrigin()}/auth/confirm?next=/`,
    },
  });
  if (error) return { error: authErrorMessage(error.code), name, email, news };

  // Com confirmação de e-mail ligada, um e-mail repetido volta "sem identidades".
  if (data.user && data.user.identities?.length === 0) {
    return { error: authErrorMessage("user_already_exists"), name, email, news };
  }
  if (data.session) redirect(safeNext(text(formData, "next")));

  return {
    ok: "Conta criada! Abra seu e-mail e toque no link de confirmação. Depois volte aqui e entre.",
    name,
    email,
    news,
  };
}

export async function requestPasswordReset(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = text(formData, "email");
  if (!email) return { error: "Escreva o e-mail da sua conta.", email };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/auth/confirm?next=/nova-senha`,
  });
  if (error && error.code !== "user_not_found") return { error: authErrorMessage(error.code), email };
  return {
    ok: "Pronto! Se esse e-mail tiver conta, chega uma mensagem com um link para criar a senha nova.",
    email,
  };
}

export async function updatePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD) return { error: authErrorMessage("weak_password") };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "session_not_found" || error.code === "bad_jwt") {
      return { error: "O link expirou. Peça um novo em \"Esqueci minha senha\"." };
    }
    return { error: authErrorMessage(error.code) };
  }
  redirect("/?senha=ok");
}

/** "Minha conta": aceitar ou parar de receber novidades por e-mail. */
export async function setNews(_prev: FormState, formData: FormData): Promise<FormState> {
  const accept = formData.get("accept") === "yes";
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_news", { p_accept: accept });
  if (error) return { error: partyErrorMessage(error) };
  revalidatePath("/conta");
  return {
    ok: accept ? "Pronto! Você vai receber novidades por e-mail." : "Pronto! Você não vai mais receber novidades.",
  };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/entrar");
}
