# Karaokê da Festa

Karaokê para festas em casa, direto no navegador. A TV mostra o vídeo, e cada convidado escolhe a música pelo celular, lendo um QR Code. No fim da música, o microfone do celular dá uma nota.

Feito para quem tem mais de 45 anos e pouca paciência com tecnologia: letras grandes, contraste alto, um botão por linha e português simples.

## Tecnologia

- Next.js (App Router) e TypeScript
- Supabase: contas, banco de dados e tempo real
- YouTube: player no navegador; busca e catálogo só no servidor
- Web Audio: detecção de afinação no próprio celular (o som não é gravado nem enviado)

## Como rodar

1. Instale as dependências: `npm install`
2. Copie `.env.example` para `.env.local` e preencha as chaves. Nunca publique esse arquivo.
3. No SQL Editor do Supabase, rode os arquivos de `supabase/migrations` em ordem.
4. Importe o catálogo de músicas: `npm run import`
5. Ligue o app: `npm run dev`
6. No computador ligado à TV, abra `http://localhost:3000/tv`

O celular precisa estar no mesmo Wi-Fi. O microfone só funciona em endereço seguro (https), ou seja, com o app publicado.

## O que dá para ajustar

- `src/config/channels.ts`: canais de karaokê do catálogo
- `src/config/score.ts`: pesos, limites e frases da nota
- `src/config/title-cleanup.ts`: limpeza dos títulos dos vídeos

## Testes

`npm test`
