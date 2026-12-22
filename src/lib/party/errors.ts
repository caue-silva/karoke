/** Traduz os códigos de erro do banco em uma frase: o que aconteceu e o que fazer. */
const MESSAGES: Record<string, string> = {
  SEM_LOGIN: "Você saiu da sua conta. Entre de novo para continuar.",
  FESTA_NAO_ENCONTRADA: "Não achamos essa festa. Confira o código com quem está organizando.",
  FESTA_ENCERRADA: "Essa festa já acabou. Peça o código da festa nova.",
  NAO_CONVIDADO: "Você ainda não entrou nessa festa. Leia o QR Code da TV de novo.",
  NAO_ANFITRIAO: "Só quem criou a festa pode fazer isso.",
  LIMITE_PESSOA: "Você já tem 2 músicas na fila. Espere uma tocar para escolher outra.",
  MUSICA_REPETIDA: "Essa música já foi escolhida nesta festa. Escolha outra.",
  MUSICA_INVALIDA: "Essa música não pode ser usada. Escolha outra da lista.",
  NAO_E_SUA_VEZ: "Sua música não está tocando agora. Espere a sua vez.",
  MUSICA_CURTA: "A música foi pulada antes da metade, por isso ficou sem nota.",
  NOTA_FORA_DE_HORA: "Não deu tempo de enviar a nota dessa música. Na próxima, deixe esta tela aberta.",
  ITEM_NAO_ENCONTRADO: "Essa música não está mais na fila.",
};

export function partyErrorMessage(error: { message?: string } | null | undefined) {
  const code = error?.message?.trim() ?? "";
  return MESSAGES[code] ?? "Não deu certo agora. Confira sua internet e tente de novo.";
}
