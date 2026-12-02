# Caixa na nuvem da ClubGraf

Guarda por 30 dias a página e o PDF que o cliente abre pelo link do orçamento e do recibo.
O CRM continua só na rede da gráfica: só a cópia do documento vai para a nuvem.

Custo: R$ 0 no plano grátis da Cloudflare (10 GB no R2 e 100 mil acessos por dia; a gráfica usa muito menos).

## Passo a passo (uma vez só, uns 15 minutos)

1. Crie uma conta grátis em https://dash.cloudflare.com/sign-up (use o e-mail da gráfica).
2. No painel, abra **R2** e clique em **Ativar R2** (pede cartão, mas o plano grátis não cobra).
3. No PC servidor, abra o PowerShell na pasta `crm\nuvem` e rode:
   ```
   npx wrangler login
   npx wrangler r2 bucket create clubgraf-caixa
   npx wrangler deploy
   ```
4. Crie a chave secreta (uma senha longa que só o CRM e a caixa conhecem):
   ```
   npx wrangler secret put CHAVE
   ```
   Cole uma senha longa (por exemplo, gerada no gerenciador de senhas) e guarde-a.
5. O `deploy` mostra o endereço da caixa (algo como `https://clubgraf-caixa.SEU-NOME.workers.dev`).
6. No arquivo `.env` do CRM (pasta `crm\server`), preencha:
   ```
   CLOUD_BOX_URL="https://clubgraf-caixa.SEU-NOME.workers.dev"
   CLOUD_BOX_KEY="a mesma chave do passo 4"
   ```
7. Reinicie o CRM. Os envios que estavam "na fila" saem sozinhos em até 5 minutos.

## Segurança
- Só quem tem a chave grava. O cliente só abre o próprio link (código aleatório, impossível de adivinhar).
- O CPF sai mascarado no orçamento e no recibo.
- As páginas não aparecem no Google (noindex) e não carregam nada de fora.
- Todo dia a caixa apaga o que passou de 30 dias.
