# Bot de WhatsApp da ClubGraf

Responde clientes no WhatsApp com **menu numerado** + **Claude** para perguntas livres, e passa a conversa
para uma pessoa quando necessário. Usa a **WhatsApp Cloud API oficial** da Meta (sem risco de banimento).

## Como funciona
- `1` produtos e preços · `2` horário/endereço · `3` orçamento/pedido · `4` atendente · `menu` volta ao início.
- Texto livre vai para o Claude, que responde só com o catálogo de `src/catalog.ts` e nunca inventa preço.
- Quando o cliente quer fechar pedido, manda arte/arquivo/áudio, reclama ou pede alguém, o bot **avisa o dono**
  (`OWNER_WHATSAPP`) e **fica calado por `HANDOFF_HOURS` horas** naquela conversa, para você atender.
  O cliente digita `menu` para reativar o bot.
- O menu avisa que o assistente é uma **inteligência artificial** que pode errar, e o `4` fala com uma pessoa sem IA.
- Palavras que sempre vão para uma pessoa (e avisam o dono): `SAIR` (parar promoções), `PRIVACIDADE` (cópia/exclusão de dados, responder em até 15 dias),
  `ARREPENDIMENTO` (desistir da compra em 7 dias) e `DENÚNCIA` (conteúdo ou direito autoral).
- A Anthropic não usa o conteúdo enviado pela API para treinar modelos (termos comerciais). Nada é guardado em disco:
  a conversa fica até 6 h na memória e os números antigos são limpos a cada hora.
- Fora do horário, o menu avisa que a resposta humana vem quando a loja abrir.

## Passo a passo
1. **Número**: a Cloud API precisa de um número que *não esteja* no app WhatsApp/WhatsApp Business comum
   (ou você migra o número, o que desativa o app nele). O ideal é um chip dedicado ao atendimento.
2. Em <https://developers.facebook.com> crie um app tipo *Business*, adicione o produto **WhatsApp**,
   cadastre o número e anote o *Phone number ID*.
3. Crie um **usuário do sistema** no Business Manager com permissão `whatsapp_business_messaging` e gere um
   **token permanente** (o token de teste expira em 24h).
4. Copie `.env.example` para `.env` e preencha (`WHATSAPP_APP_SECRET` está em Configurações do app > Básico).
5. Suba o servidor (precisa de HTTPS público: Railway, Render, Fly.io, VPS com Caddy…):
   ```bash
   npm install
   npm start          # Node 22.18+
   ```
   Teste local: `npx cloudflared tunnel --url http://localhost:3000` dá uma URL https temporária.
6. No painel da Meta, WhatsApp > Configuração > Webhook: URL `https://SEU-DOMINIO/webhook`, token de
   verificação igual a `WHATSAPP_VERIFY_TOKEN`, e assine o campo **messages**.

## Regras do WhatsApp para saber
- O bot só pode responder livremente **até 24h depois da última mensagem do cliente**. Fora disso só com
  *templates* aprovados (não incluídos aqui).
- A Meta cobra por conversa/mensagem conforme a categoria; respostas dentro da janela de 24h iniciadas
  pelo cliente são as mais baratas. Veja a tabela de preços atual no painel.
- O Claude cobra por mensagem (API da Anthropic). `CLAUDE_MODEL` troca o modelo; o padrão é `claude-opus-5-5`
  com esforço baixo. Para reduzir custo, use um modelo menor.

## Limitações atuais
- Histórico e pausas ficam **em memória**: reiniciar o servidor zera. Para produção, troque os `Map` por Redis/DB.
- Só texto é lido; imagens/áudios/arquivos viram atendimento humano.
- `src/catalog.ts` é uma cópia de `../src/data.ts`: ao mudar preços no app, atualize aqui.

## Estrutura
`src/server.ts` webhook + assinatura · `src/bot.ts` menu e regras · `src/ai.ts` Claude · `src/whatsapp.ts` Cloud API · `src/catalog.ts` dados da loja.
