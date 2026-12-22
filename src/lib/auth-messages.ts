/** Erros do login em português simples: o que aconteceu e o que fazer, em uma frase. */
export function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "E-mail ou senha errados. Confira e tente de novo.";
    case "email_not_confirmed":
      return "Falta confirmar seu e-mail. Abra o e-mail que enviamos e toque no link.";
    case "user_already_exists":
    case "email_exists":
      return "Esse e-mail já tem conta. Toque em \"Já tenho conta\" para entrar.";
    case "weak_password":
      return "Senha muito curta. Use pelo menos 6 letras ou números.";
    case "email_address_invalid":
    case "validation_failed":
      return "Esse e-mail parece errado. Confira e tente de novo.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
    case "same_password":
      return "Essa já é a sua senha atual. Escolha uma senha diferente.";
    case "signup_disabled":
      return "A criação de contas está desligada. Fale com quem organizou a festa.";
    default:
      return "Não deu certo agora. Confira sua internet e tente de novo.";
  }
}
