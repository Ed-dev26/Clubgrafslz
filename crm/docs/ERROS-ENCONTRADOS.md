# Erros encontrados (registro)

Lista do que deu erro ou estava errado, para o Edvan acompanhar. Atualizada a cada fase.

## Antes da reformulação (versão inicial, PR #2)

| # | O que estava errado | Como foi achado | Situação |
| --- | --- | --- | --- |
| 1 | No GitHub, a instalação do zero quebrava: o "Prisma Client" não era gerado depois do `npm ci`. O mesmo erro aconteceria no instalador do Windows. | Teste automático no GitHub (CI) | Corrigido |
| 2 | O instalador do Windows ia gravar o `.env` com BOM (padrão do PowerShell 5) e o sistema não leria a 1ª linha (endereço do banco). | Revisão do script | Corrigido |
| 3 | Sem HTTPS, o navegador tentava forçar HTTPS nos arquivos da tela e a página quebraria no modo de teste. | Teste local | Corrigido |
| 4 | O quadro de pedidos mostrava só os 30 mais recentes: pedidos antigos em andamento sumiriam. | Teste local com dados de exemplo | Corrigido |
| 5 | Ao criar pedido, a lista de clientes trazia só 20 nomes. | Revisão do código | Corrigido |
| 6 | O painel repetia a mesma informação em dois cartões ("pedidos no mês"). | Print do painel | Trocado por "Ticket médio" |
| 7 | As iniciais do usuário saíam como "E(" por causa do parêntese no nome. | Print do menu | Corrigido |
| 8 | Os dados de exemplo exigiam superusuário do banco para serem recriados. | Teste local | Corrigido |
| 9 | Os testes falhavam por excesso de logins seguidos (o limite de segurança funcionou; o teste é que estava errado). | Testes automáticos | Teste corrigido; o limite ficou |
| 10 | Os scripts do Windows nunca rodaram num Windows de verdade. | Limitação conhecida | Pendente: validar na instalação |
| 11 | Não houve protótipo para você aprovar antes de programar. | Sua pergunta | Corrigido no novo processo por fases |

## Fase 1: login e painel (protótipo)

Encontrados ao testar o protótipo nos 6 cenários, e já corrigidos:

| # | O que estava errado | Como foi corrigido |
|---|---|---|
| 12 | Backup atrasado aparecia só como uma etiqueta pequena no canto. Fácil de não ver. | Faixa vermelha no topo do painel dizendo há quantos dias foi o último backup e o que conferir. |
| 13 | Mês no prejuízo mostrava o resultado negativo em preto, com ícone verde de cofrinho. | Valor negativo em vermelho, com ícone de queda. |
| 14 | Sistema novo (sem dados) mostrava um gráfico vazio com eixo "R$ 0,01 … R$ 0,04". | Mensagem explicando que o gráfico aparece no primeiro pagamento. Listas vazias também ganharam aviso. |
| 15 | Logo usava caminho fixo `/logo-clubgraf.png`; sumiria se o CRM rodasse fora da raiz do endereço. | Caminho relativo (`BASE_URL`) no login, menu e troca de senha. |
| 16 | Tela de primeiro acesso (criar senha) não tinha a logo da gráfica. | Logo adicionada. |
| 17 | No celular, a pílula amarela do protótipo cobria o aviso "Conexão protegida..." no fim do login (achado pelo Edvan). | Pílula menor no celular ("Teste · cenário") e espaço livre no fim da página para nada ficar escondido. |

| 18 | No celular ou em janela estreita, o menu lateral sumia: não dava para trocar de tela, mudar o tema nem sair do sistema. Achado pelos testes automáticos. | Barra no topo com botão de menu, que abre o menu lateral por cima da tela. |
| 19 | Na tela "Crie sua senha", os nomes dos campos não estavam ligados aos campos (leitor de tela e testes não sabiam qual era qual). Achado pelos testes automáticos. | Cada nome agora aponta para o seu campo. |

Testes automáticos de telas (Playwright) criados: 13 testes, rodando no computador e no celular a cada envio para o GitHub.

Verificado: o código do protótipo e os usuários de demonstração não entram na versão real (build de produção conferido).

Protótipo aprovado pelo Edvan em 01/12/2026.

### Fase 1 ligada ao banco real

| # | O que estava errado | Como foi corrigido |
|---|---|---|
| 20 | Login: um usuário desativado recebia "Usuário desativado" mesmo com a senha errada. Assim, qualquer pessoa descobria quais e-mails existem no sistema. | O aviso de desativado só aparece depois da senha certa. Com senha errada, a mensagem é a mesma de um e-mail que não existe. |
| 21 | Painel: o faturamento comparava o mês atual (incompleto) com o mês passado inteiro. No dia 1º sempre mostrava queda de quase 100%. | Compara com o mesmo período do mês passado (do dia 1 até o mesmo dia). |

Testes novos no servidor (`test/fase1.test.ts`): painel por perfil, primeiro acesso, sair, 30 min parado, usuário desativado e comparação com o mês passado. Conferido também com o CRM real rodando no navegador (computador e celular).
