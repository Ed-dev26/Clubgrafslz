# Relatório do processo: CRM ClubGraf

Registro contínuo de como o CRM foi feito: ferramentas, etapas, testes e correções. Atualizado a cada fase. No final vira o relatório completo, com o passo a passo de instalação no PC da gráfica.

## 1. Linha do tempo

| Data | Etapa | Commit |
|---|---|---|
| 29/11/2026 | Plano e arquitetura aprovados (rede local, 1 PC servidor + 2 PCs, Windows 10) | - |
| 29/11/2026 | Base do CRM: login, perfis, auditoria, financeiro, backup, LGPD | 602c73e |
| 29/11/2026 | Correção do CI (Prisma Client) e logo da ClubGraf | 2722a04, 5e88875 |
| 30/11/2026 | Pedido do Edvan: refazer em fases, com protótipo aprovado antes | - |
| 30/11/2026 | Fase 1, protótipo: login e painel | f8053d9, 109016f |
| 30/11/2026 | Ferramenta de verificação das telas (Playwright) | a71346f |
| 30/11/2026 | Sentry (avisos de erro) | 086f065 |
| 01/12/2026 | Fase 1 aprovada e ligada ao banco | 6592e10 |
| 01/12/2026 | Fase 2, protótipo: clientes | 41bf0ac |
| 01/12/2026 | Fase 2 aprovada e ligada ao banco | 6bbdd47 |
| 01/12/2026 | Fase 3, protótipo: pedidos, com ajustes pedidos pelo Edvan | 0322d27, 2dbfcc9 |
| 01/12/2026 | Fase 3 aprovada e ligada ao banco | 04283d2 |
| 01/12/2026 | Fase 4, protótipo: financeiro, com ajustes do Edvan (planilha e celular) | be8a6ae |
| 01/12/2026 | Fase 4 aprovada | - |
| 01/12/2026 | Modelo personalizado da planilha (Excel com a marca) proposto e aprovado | - |
| 01/12/2026 | Fase 4 ligada ao banco, com a planilha Excel | cd647c4 |
| 01/12/2026 | Fase 5, protótipo: usuários e auditoria | 14cca10 |
| 01/12/2026 | Fase 5 aprovada e ligada ao banco | 204ef8e |
| 01/12/2026 | Fase 6, protótipo: backup e LGPD | b43260b |
| 01/12/2026 | Fase 6 aprovada e ligada ao banco | 10d9b8e |
| 01/12/2026 | Relatório completo, levantamento de 32 relatórios e plano do orçamento (link pela caixa na nuvem, escolhido pelo Edvan) | - |
| 01/12/2026 | Gerador de orçamento, protótipo | 11546cc, 239a9c7 |
| 01/12/2026 | Cadastro de produtos, protótipo (pedido do Edvan) | - |
| 02/12/2026 | Aprovados: produtos, recibo, Pacote 3 "Cliente volta", orçamento e lista dos 32 relatórios | - |
| 02/12/2026 | Produtos ligados ao banco, com importação dos 46 produtos no instalador | b39470c |
| 02/12/2026 | Pacote 3 "Cliente volta" ligado ao banco | e071f14 |
| 02/12/2026 | Recibo de pagamento ligado ao banco | c3c2007 |
| 02/12/2026 | Gerador de orçamento ligado ao banco, PDF pelo Edge, Gmail, caixa na nuvem e fila de envios | 886833b |
| 03/12/2026 | Campo Qtd. do pedido corrigido (achado pelo Edvan no celular) | 9db085f |
| 03/12/2026 | Ilustração original na tela de entrada (agendas, cartão com a logo), aprovada pelo Edvan | 29a23ea |
| 03/12/2026 | Protótipo da Leva 1 dos relatórios: ordem de serviço, pedido confirmado (com link), comprovante de entrega e resposta LGPD; aprovado pelo Edvan | c932f24 |
| 03/12/2026 | Leva 1 dos relatórios ligada ao banco, e verificação de ponta a ponta do sistema real (pedido do Edvan) | ver commit da Leva 1 |

## 2. Ferramentas usadas

| Parte | Ferramenta | Para quê |
|---|---|---|
| Telas | React 19 + TypeScript + Vite | Telas do CRM, abertas no navegador de cada PC |
| Telas | lucide (ícones), Recharts (gráficos) | Visual igual ao app |
| Planilhas | ExcelJS | Planilha do mês no modelo da ClubGraf (.xlsx) |
| Servidor | Node.js 22 + Fastify 5 | Recebe os pedidos das telas na rede local |
| Conferência de dados | Zod | Recusa dado errado antes de gravar |
| Banco | PostgreSQL + Prisma (migrações e tipos) | Guarda tudo, com chaves entre tabelas |
| Segurança | Argon2id (senhas), AES-GCM (CPF e telefone), cookies de sessão, limite de tentativas | Proteção de acesso e dos dados (LGPD) |
| Testes do servidor | Vitest, contra um banco PostgreSQL de verdade | Confere regras e permissões |
| Testes das telas | Playwright (computador e celular Pixel 7) | Clica nas telas como uma pessoa |
| Teste a cada envio | GitHub Actions (jobs "testes" e "telas") | Roda tudo de novo sozinho |
| Avisos de erro | Sentry | Avisa quando algo quebra depois de instalado |
| Protótipos | Modo "mock" (dados falsos) com 7 cenários | Aprovar a tela antes de ligar ao banco |

## 3. Como cada fase é feita

1. Protótipo com dados falsos, sem banco, publicado num link para o Edvan testar.
2. Teste em 7 cenários: dia normal, backup atrasado, mês no prejuízo, sistema novo, movimento grande, rede lenta e PC servidor desligado.
3. Testes automáticos das telas (Playwright), no computador e no celular.
4. Erros e melhorias anotados em `ERROS-ENCONTRADOS.md`.
5. Aprovação do Edvan.
6. Ligação ao banco real: migração, regras no servidor e testes do servidor.
7. Conferência no navegador com o servidor real.
8. Resumo enviado ao Edvan: proteções, testes e erros corrigidos.

## 4. Fases

### Fase 1: login e painel
- Protótipo, 6 cenários. Aprovada em 01/12.
- Erros corrigidos: 12 a 21 (10).
- Testes: 13 de tela e 7 de servidor.

### Fase 2: clientes
- Protótipo com 46 ou 1.250 clientes falsos. Aprovada em 01/12.
- Erros corrigidos: 22 a 37 (16).
- Testes: 10 de tela e 11 de servidor.

### Fase 3: pedidos
- Protótipo com quadro por etapa, abas no celular e cadastro rápido de cliente. Aprovada em 01/12.
- Erros corrigidos: 38 a 57 (20). Os itens 49 a 51 foram achados pelo Edvan.
- Testes: 12 de tela e 12 de servidor.
- Ligação ao banco:
  - chaves entre pedido, cliente, item e produto;
  - transação (pedido, itens, histórico e auditoria juntos);
  - trava na mudança de etapa;
  - conferência com Zod;
  - migração com ajuste dos pedidos antigos;
  - histórico em que o sistema só pode acrescentar;
  - Produção sem valores.

### Fase 4: financeiro (aprovada em 01/12)
- Protótipo com resumo do mês, contas vencidas, ligação com pedido, contas repetidas, data do pagamento e planilha para o contador.
- Erros e melhorias: 58 a 84 (27). Itens 74 a 76 achados pelo Edvan.
- Testes: 11 de tela e 11 de servidor (incluindo cliques ao mesmo tempo).
- Ligação ao banco:
  - datas sempre no horário de São Luís;
  - baixa só vale uma vez (gravação condicional);
  - estorno e recebimento de pedido com trava;
  - categorias fixas;
  - planilha Excel com a marca, registrada na auditoria.

### Fase 5: usuários e auditoria (aprovada em 01/12)
- Protótipo de usuários: editar, desbloquear, desconectar de todos os PCs, confirmação antes de mudar, tabela de perfis.
- Protótipo de auditoria: alertas de segurança, filtros, busca, páginas e detalhe "antes e depois".
- Banco real: regras repetidas no servidor (não mexer em si mesmo, último administrador protegido com trava no banco), auditoria com nomes legíveis calculados na hora, campos sensíveis nunca mostrados, cliente anonimizado nunca volta a aparecer, índices novos.
- Erros e melhorias: 85 a 109 (25).
- Testes: 12 de tela e 15 do servidor.

### Fase 6: backup e LGPD (aprovada em 01/12)
- Protótipo de backup: situação no topo, onde estão as cópias, teste de restauração, espaço no disco, histórico com noites sem backup, "Fazer backup agora" e "Como restaurar".
- Protótipo de LGPD: pedidos dos clientes com prazo de 15 dias, anonimizar ao concluir exclusão, clientes parados há mais de 5 anos, responsável pelos dados e aviso de privacidade.
- Banco real: histórico de backup que não pode ser alterado, 3 cópias (PC, HD externo, Google Drive), trava contra dois backups juntos, teste semanal de restauração num banco separado, restauração que aceita backups antigos e volta sozinha se falhar, atalho "Restaurar backup" no Windows, apagar dados pessoais da auditoria só por função protegida do banco.
- Erros e melhorias: 110 a 135 (26).
- Testes: 12 de tela e 13 do servidor; restauração testada de verdade com um backup de 29/11.

## 4b. Próximas etapas combinadas (depois das 6 fases)

- **Gerador de orçamento** (pedido do Edvan em 01/12/2026):
  - usar exatamente o modelo de orçamento da ClubGraf já aprovado (`modelo-orcamento-clubgraf`);
  - gerar o PDF para imprimir;
  - enviar por link no e-mail e no WhatsApp.
  - Mesmo processo das fases: protótipo, aprovação e só então banco real.
  - Como o CRM fica na rede local, o link para o cliente vai precisar de um acesso de fora; as opções serão propostas na hora.
- **Levantamento de relatórios e documentos** (pedido do Edvan em 01/12/2026):
  - listar todos os relatórios e documentos que a gráfica pode ou precisa ter, além do orçamento: recibos, planilhas, relatório de despesas, relatório de auditoria e outros;
  - apresentar a lista para aprovação;
  - depois implantar cada um no sistema, com o mesmo processo: protótipo, aprovação e banco real.

### Gerador de orçamento (protótipo, aguardando aprovação)
- Botão "Orçamento" no pedido (Atendimento e Administrador), prévia no modelo aprovado da ClubGraf, validade, prazo, entrega, condição, forma e observações.
- Envio por WhatsApp (mensagem pronta) e e-mail, com link que vence em 30 dias; versão nova quando o orçamento muda; registro de quem enviou e se o cliente abriu.
- Página do cliente: total, itens, "Aprovar pelo WhatsApp", PDF completo, avisos de link vencido e link errado.
- Cenário novo "Internet caiu": o envio fica na fila.
- Erros e melhorias: 136 a 139 (4). Testes: 9 de tela (17 execuções; 1 só vale no celular).

### Cadastro de produtos (protótipo, aguardando aprovação)
- Tela "Produtos": preço, custo, margem, unidade, prazo de produção e descrição padrão (sai no orçamento); busca e filtro por categoria.
- Administrador cadastra e altera; Financeiro e Atendimento só consultam (Atendimento sem custo); Produção não vê.
- Desativar em vez de apagar quando o produto já foi usado; histórico de preço; aviso de preço abaixo do custo.
- Erros e melhorias: 140 a 145 (6). Testes: 9 de tela (18 execuções).
- Produtos reais (46 itens, sem preço, botão Editar): erros 146 a 153 (8). Testes de produtos: 12 de tela (24 execuções).
- Recibo de pagamento (pedido entregue, PDF, WhatsApp e e-mail): erros 154 a 158 (5). Testes: 6 de tela (12 execuções). Permissão nova "recibos:emitir" (Administrador, Financeiro, Atendimento); dar baixa só com "financeiro:editar".
- Pacote 3 "Cliente volta" (origem do cliente, repetir pedido, lembrete de recompra): erros 159 a 164 (6). Testes: 8 de tela (16 execuções).

### No banco real (02/12/2026)
- **Produtos:** preço e custo opcionais, histórico de preço que não pode ser alterado, regras no próprio banco (preço > 0, prazo 0 a 60, nome sem repetir), custo escondido de quem não vê o financeiro, produto sem preço fora do pedido, apagar só se nunca usado. Importação dos 46 produtos no instalador e na atualização (só se o cadastro estiver vazio). Erros 165 a 169. Testes: 13 do servidor + 1 de lista.
- **Pacote 3 "Cliente volta":** origem do cliente (só da lista, também no banco), painel de origens (valor só para o financeiro), histórico do cliente com itens para repetir, lembrete de recompra (só pedidos entregues; LGPD: oferecer só com autorização; marcar só o que está na lista; auditoria). Erros 170 a 174. Testes: 13 do servidor + 1 de lista.
- **Recibo:** número sequencial sem buracos, mesmo número se nada mudou, recibo novo que substitui quando há novo pagamento ou estorno, baixa só pelo Financeiro (vai para o Financeiro e a auditoria), recibo não pode ser alterado no banco, nome e CPF não ficam no recibo (vêm do cadastro criptografado), envio por link pela caixa na nuvem ou na fila. Erros 175 a 180. Testes: 10 do servidor.

- **Orçamento:** versões que não podem ser alteradas (mesmo orçamento = mesma versão), PDF pelo Microsoft Edge do PC servidor, e-mail pelo Gmail com PDF anexado, WhatsApp com mensagem pronta, link pela caixa na nuvem (Cloudflare Worker + R2, código em `crm/nuvem`), fila automática sem internet, "cliente abriu", LGPD (CPF mascarado, apagar da nuvem ao anonimizar). Um só pacote de documentos para tela, PDF e link. Erros 181 a 191. Testes: 9 de orçamento + 6 da caixa na nuvem + 2 novos de recibo (PDF e link).
- **Leva 1 dos relatórios (03/12/2026):** ordem de serviço (ficha por item salva no pedido, sem valores, Produção só lê), pedido confirmado (guardado sem nome e documento do cliente, link `c/` na caixa na nuvem, e-mail com PDF, fila, "cliente abriu"), comprovante de entrega (CPF de quem retira só mascarado, pedido vai para Entregue com histórico, auditoria sem o nome), resposta LGPD (só PDF, só Administrador, auditoria com protocolo). LGPD: anonimizar apaga os links do pedido confirmado e o nome de quem retirou. Erros 193 a 197. Testes: 13 do servidor + 5 de tela.
- **Verificação de ponta a ponta (03/12/2026, pedido do Edvan):** servidor de produção + PostgreSQL + tela de produção + caixa na nuvem (o mesmo código do Worker), com 4 perfis. Passos conferidos: todas as telas abrem; cadastrar produto, cliente e pedido; orçamento (prévia, WhatsApp, link, PDF); etapas do pedido; ordem de serviço; pedido confirmado (WhatsApp, e-mail na fila, link, PDF); comprovante de entrega; recibo (baixa, WhatsApp, link, PDF); os 3 links do cliente com página e PDF; planilha do mês (.xlsx); painel e lembrete de recompra; resposta LGPD; auditoria; backup; permissões de Produção e Atendimento; anonimizar apagando os 3 links da nuvem. Resultado: tudo certo, nenhum erro do servidor nem da tela. Achado e corrigido: o aviso dizia "sem internet" quando, na verdade, faltava configurar a caixa na nuvem ou o Gmail (erro 197).
- **Falta configurar com o Edvan:** conta grátis da Cloudflare (`crm/nuvem/LEIA-ME.md`) e senha de app do Gmail (INSTALACAO.md, Parte 4). Sem elas tudo funciona, e os envios por link ficam na fila.

### Pacote Vendas (aprovado em 03/12/2026, no banco real)
Saiu da pesquisa comercial (página "CRM ClubGraf: plano comercial") e das respostas da gráfica.
- Tela nova **Vendas** (Administrador e Atendimento): funil A enviar → Aguardando resposta → Em conversa → Aprovado → Perdido, com o total em R$ por etapa, taxa de fechamento e valor perdido em 30 dias.
- **Cobrar hoje**: lembrete com 2, 5 e 10 dias sem resposta, mensagem pronta (dá para editar) e abertura do WhatsApp; a cobrança fica registrada.
- **Motivo de perda** obrigatório (preço, prazo, comprou em outro lugar, desistiu, sem resposta, outro) e gráfico "Por que perdemos".
- **Regra de pagamento**: 50% na encomenda e 50% na retirada; abaixo de R$ 150 tudo adiantado. Aparece ao aprovar, no orçamento e no pedido. Produção só começa com o sinal pago (gerente libera com motivo).
- Testes: `e2e/vendas.spec.ts` (6 testes × computador e celular = 12). Erros 198 a 200.
- **No banco real (03/12):** tabelas `sales_follow_ups` (uma cobrança por etapa; o sistema não consegue alterar) e `sales_leads` (Em conversa e motivo de perda). A data de envio vem do primeiro envio do orçamento. Rota `/api/sales` (Administrador e Atendimento; Produção recebe 403). Regra de pagamento no servidor: condição padrão do orçamento e correção para 100% abaixo de R$ 150 (salvar, PDF e envio). Trava do sinal no servidor: Aprovação → Produção confere as receitas pagas e não estornadas do pedido; só o Administrador libera, com motivo no histórico e na auditoria. O pedido mostra quanto falta de sinal. LGPD: o detalhe do motivo de perda é apagado ao anonimizar. Testes: `test/vendas.test.ts` (9). Erros 201 a 205. Verificação no sistema real pela tela (servidor instalado + PostgreSQL): orçamento abaixo de R$ 150 sai 100% adiantado, funil abre, cobrança abre o WhatsApp, perda com motivo, aprovação com o sinal, Atendimento travado sem sinal, gerente libera com motivo no histórico, Produção sem acesso. Sem erros de tela nem do servidor.

### Pacote Preço certo (protótipo, 03/12/2026, aguardando aprovação)
Respostas da gráfica: lona e adesivo por m², pedido mínimo de R$ 39; sem tabela por tipo de cliente; 5% de desconto quando o cliente pede.
- **Pedido novo**: produto em M² pede largura e altura (m); mostra área por peça, área total, valor e "mínimo de R$ 39" quando aplica; quem vê custo vê a margem.
- **Calcular m²** (tela Produtos): calculadora rápida para o balcão, sem criar pedido; produto sem preço pode ser simulado digitando o preço do m².
- **Desconto**: botão "Dar 5%" (valor e motivo prontos); acima de 5% só o Administrador. Vendas mostra os descontos dados em 30 dias.
- Testes: `e2e/preco-certo.spec.ts` (6 × computador e celular = 12). Erros 206 a 208.
- No banco real falta: colunas widthCm/heightCm no item, cálculo de m² e mínimo no POST do pedido (usar `lib/area.ts`), limite de 5% no servidor, `discountCents`/`discountCount` em `/api/sales`.

## 5. Números até agora

| | Quantidade |
|---|---|
| Erros e problemas corrigidos | 205 registrados (1 pendente: scripts do Windows, a validar na instalação) |
| Testes do servidor | 178 (vendas, documentos do pedido, login, painel, clientes, pedidos, financeiro, usuários, auditoria, backup, LGPD, segurança, Sentry, unidades, produtos, cliente volta, recibos, orçamentos, caixa na nuvem) |
| Testes das telas | 111 testes × 2 aparelhos = 222 execuções (2 puladas de propósito) |
| Verificação de ponta a ponta no sistema real | 38 passos, 4 perfis, sem erros |
| Cenários de protótipo | 8 (novo: internet caiu) |

## 6. Instalação no PC da gráfica

Passo a passo em `INSTALACAO.md` (PC servidor, outros PCs, usuários, dia a dia) e `RESTAURAR-BACKUP.md`. Os scripts do Windows ainda precisam ser conferidos num Windows de verdade, junto com o Edvan, na primeira instalação.
