# Fornecedores que tratam dados e SDKs de terceiros

Itens 8, 22 e 23 da revisão. Atualizado em 04/12/2026. Não substitui a revisão de um advogado.

## Fornecedores (operadores) para fechar contrato de tratamento de dados

| Fornecedor | Sistema | O que recebe | Onde fica | Contrato / DPA |
| --- | --- | --- | --- | --- |
| Meta (WhatsApp Cloud API e WhatsApp do celular) | App, cardápio, bot, CRM | Número, nome do perfil, mensagens, artes enviadas | EUA e outros | Aceitar os Termos do WhatsApp Business e o "Data Processing Terms" no Meta Business Manager |
| Anthropic (Claude) | Bot do WhatsApp | Texto que o cliente escreve ao assistente (até 12 mensagens, 6 h) | EUA | Termos comerciais + DPA da Anthropic (já incluído nos termos comerciais; guardar cópia). A Anthropic não treina modelos com conteúdo da API |
| Sentry (Functional Software) | App, cardápio, CRM | Relatórios de erro sem nome, telefone, e-mail ou CPF (apagados antes do envio) | Alemanha (região DE) | Aceitar o DPA do Sentry (sentry.io/legal/dpa). Ligar "Prevent Storing of IP Addresses" nos 3 projetos |
| Google (Gmail) | CRM | E-mail do cliente, orçamento e recibo em PDF | EUA e outros | Conta Google Workspace tem "Cloud Data Processing Addendum"; Gmail grátis não tem DPA: preferir Workspace |
| Google (Play Console) | App | Dados de instalação e falhas que o próprio Google Play coleta | EUA e outros | Aceitar o contrato de distribuição; preencher a "Segurança dos dados" na Play Console |
| Cloudflare (R2) | CRM | Orçamentos e recibos por link (CPF/CNPJ mascarado), 30 dias | Global | DPA da Cloudflare (cloudflare.com/cloudflare-customer-dpa), aceito junto com os termos da conta |
| GitHub (Microsoft) | Cardápio (GitHub Pages) | IP de quem acessa (registro de acesso do servidor) | EUA | Termos do GitHub + DPA da GitHub |
| Expo (EAS) | App | Só o código para montar o app. Não recebe dados de clientes | EUA | Não é operador de dados de clientes |

Os itens marcados como "aceitar" dependem de você, porque é você quem tem a conta em cada serviço.

## SDKs e bibliotecas de terceiros: o que cada um coleta

| Sistema | SDK / serviço | Coleta dados do usuário? | Decisão |
| --- | --- | --- | --- |
| App | Expo (router, image, constants, linking, linear-gradient, status-bar), React Native, Reanimated, Gesture Handler, Screens, Safe Area | Não | Mantidos: são a base do app |
| App | AsyncStorage (novo) | Guarda no próprio celular a conta, o aceite e as escolhas | Mantido: necessário para provar o aceite |
| App | @sentry/react-native (PR #4) | Erros técnicos, sem dados pessoais | Mantido, sem IP, sem print de tela |
| App | Google Analytics, Firebase, Facebook SDK, AdMob | Não usados | Nada para tirar |
| Cardápio | Google Fonts | Mandava o IP do visitante ao Google | **Tirado**: fontes agora ficam no próprio site |
| Cardápio | Sentry browser (PR #4) | Erros técnicos, sem dados pessoais | Mantido; só liga com DSN |
| Cardápio | Cookies | Nenhum cookie. Usa só o armazenamento do navegador para carrinho, nome e aceite (necessário) | Expira em 90 dias; botão para apagar |
| Bot | @anthropic-ai/sdk, WhatsApp Cloud API | Mensagens do cliente | Mantidos, com aviso de IA |
| CRM | Sentry Node/Browser, Nodemailer (Gmail), Worker da Cloudflare (pasta crm/nuvem), Prisma, Fastify | Ver tabela de fornecedores | Mantidos |

Não foi encontrado nenhum rastreador de publicidade ou estatística. Por isso não há banner de cookies: a orientação da ANPD exige consentimento só para cookies não necessários. Se um dia entrar Google Analytics, Meta Pixel ou parecido, ele só pode carregar depois do "Aceitar", com botão "Recusar todos" do mesmo tamanho.
