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


## Fase 2: clientes (protótipo)

Achados ao revisar a tela antiga e testar o protótipo. Já corrigidos no protótipo:

| # | O que estava errado | Como foi corrigido |
|---|---|---|
| 22 | A lista mostrava só os primeiros 20 clientes. Do 21º em diante, ninguém achava (só pela busca). | Páginas com "Anterior / Próxima" e "Página X de Y". Testado com 1.250 clientes. |
| 23 | Não existia botão para editar um cliente (o servidor aceitava, mas a tela não tinha). | Botão "Editar" no cadastro do cliente. |
| 24 | Não dava para buscar pelo WhatsApp, que é como a gráfica mais identifica o cliente. | Busca por nome, WhatsApp, e-mail ou CPF/CNPJ. |
| 25 | CPF/CNPJ e telefone sem máscara e sem aviso: o erro só aparecia depois de salvar. | Máscara enquanto digita e aviso na hora ("CPF inválido", "Telefone incompleto"). |
| 26 | CPF repetido dava só "Já existe um cliente com esse CPF/CNPJ", sem dizer qual. | A mensagem diz o nome do cliente que já tem esse CPF. |
| 27 | Anonimizar (LGPD) usava a janelinha "OK/Cancelar" do navegador: um clique errado apagava os dados para sempre. | Confirmação dentro da tela: é preciso digitar ANONIMIZAR. |
| 28 | No celular, a tabela de clientes ficava espremida e cortada. | No celular cada cliente vira um cartão com nome, WhatsApp e total. |
| 29 | Lista vazia não explicava nada (sistema novo ou busca sem resultado). | "Cadastrar o primeiro cliente" ou "Nenhum cliente encontrado para ...". |
| 30 | Ao ir para a próxima página, a tela continuava lá embaixo. | Volta para o topo da lista. |
| 31 | O protótipo travava no cenário "Sistema novo" (lista vazia). Achado pelos testes automáticos. | Corrigido nos dados falsos. |

Novo: botão "Abrir WhatsApp" no cadastro do cliente.

Testes automáticos de clientes: 10 testes (`e2e/fase2-clientes.spec.ts`), no computador e no celular.

Protótipo aprovado pelo Edvan em 01/12/2026.

### Fase 2 ligada ao banco real

| # | O que estava errado | Como foi corrigido |
|---|---|---|
| 32 | O servidor não sabia buscar pelo WhatsApp (o telefone fica criptografado). | Índice protegido dos 8 últimos dígitos: acha com ou sem DDD, com ou sem máscara, sem guardar o número aberto. Clientes antigos são preparados sozinhos na atualização. |
| 33 | Editar um cliente colocando o CPF de outro dava erro 500 ("erro interno"). | Aviso claro dizendo de qual cliente é o CPF. |
| 34 | Editar sem mandar CPF ou telefone apagava esses dados. | Campo não enviado continua como estava. Enviado vazio apaga. |
| 35 | Dava para mudar um cliente de pessoa física para empresa e ficar com o CPF no lugar do CNPJ. | Ao mudar o tipo, é preciso informar o novo documento (ou deixar vazio). |
| 36 | Telefone com poucos números era aceito pelo servidor. | Servidor recusa: precisa ter DDD + número. |
| 37 | Um teste antigo do login comparava duas mensagens que vinham vazias, então passava sem testar nada. | Teste corrigido para ler o campo certo da mensagem de erro. |

Testes novos no servidor (`test/fase2.test.ts`): 11 testes de busca, CPF repetido, edição, campos mantidos e auditoria. Conferido também com o CRM real rodando no navegador.

## Fase 3: pedidos (protótipo)

Achados ao revisar a tela antiga de pedidos. Já corrigidos no protótipo:

| # | O que estava errado | Como foi corrigido |
|---|---|---|
| 38 | O formulário de pedido não tinha campo de prazo. Por isso o aviso "Atrasado" nunca aparecia. | Campo "Prazo de entrega", já sugerido pelo produto que demora mais. Não aceita data passada. |
| 39 | Não dava para abrir um pedido e ver itens, observações e quem mexeu nele. | Tela do pedido com itens, valores, observações e histórico (quem mudou, quando e por quê). |
| 40 | Não existia cancelar pedido nem voltar etapa (ex.: cliente pediu ajuste na arte). | Botões "Voltar para..." e "Cancelar pedido", sempre com motivo obrigatório. |
| 41 | O servidor aceitava pular etapas (Orçamento direto para Entregue), e a Produção podia tirar um pedido do Orçamento direto para Produção, sem aprovação. | Uma etapa por vez. Produção só começa um pedido já aprovado, marca como pronto ou volta para produção. |
| 42 | A Produção via o valor dos pedidos no quadro, embora o painel esconda dinheiro desse perfil. | Produção vê itens e prazos, sem valores. |
| 43 | Não havia como dar desconto: o preço era sempre o da tabela. | Campo de desconto em R$, com motivo obrigatório. Não pode passar do valor do pedido. |
| 44 | Para escolher o cliente, uma lista com todos os nomes (com 1.250 clientes, impossível achar). | Digita o nome e escolhe entre os encontrados. |
| 45 | Não dava para procurar um pedido pelo número ou pelo cliente. | Busca no quadro. |
| 46 | No celular, as 6 colunas ficavam lado a lado, espremidas. | No celular, abas por etapa (Orçamento, Arte, ...). |
| 47 | Pedidos atrasados só apareciam cartão por cartão. | Faixa vermelha "N pedidos com prazo vencido", que filtra só os atrasados. |
| 48 | O formulário não tinha campo de observações (cores, tamanhos, entrega). | Campo "Observações". |
| 49 | (Achado pelo Edvan no celular.) Ao digitar um cliente que não existe, o aviso "Escolha o cliente" só aparecia no fim do formulário, longe do campo. | O campo Cliente fica vermelho, mostra o aviso logo abaixo e a tela volta até ele. |
| 50 | (Achado pelo Edvan.) Para um cliente novo era preciso fechar o pedido, ir em Clientes e começar tudo de novo. | Botão "Cadastrar cliente novo" dentro do pedido: nome e WhatsApp, e o que já foi preenchido continua lá. |
| 51 | (Achado pelo Edvan.) No celular o nome do produto ficava cortado ("Cartão de Visi", "Panfletos e Fo"), porque o preço ia junto no mesmo campo. | O campo mostra só o nome, ocupa a linha toda, e embaixo aparece o nome inteiro com o preço. |

### Fase 3 ligada ao banco real (depois da aprovação)

Tudo o que o protótipo mostrava agora vale no servidor: desconto e motivo gravados, uma etapa por vez, o que a Produção pode mover, motivo obrigatório para voltar e cancelar, histórico do pedido e valores escondidos da Produção. Encontrados ao ligar:

| # | O que estava errado | Como ficou |
|---|---|---|
| 52 | O servidor não tinha a tela "abrir pedido" (itens, histórico): o protótipo funcionava, o sistema real daria "não encontrado". | Nova rota que devolve o pedido com o histórico. |
| 53 | O prazo era gravado à meia-noite de Londres. Em São Luís isso aparece como o dia anterior (prazo 03/12 virava 02/12). | O prazo é gravado ao meio-dia de São Luís, e "data que já passou" é conferida no horário da loja. |
| 54 | Dois computadores movendo o mesmo pedido no mesmo segundo podiam deixar a etapa errada. | O pedido fica travado durante a mudança; o segundo espera o primeiro terminar. |
| 55 | Dava para criar pedido para um cliente anonimizado (LGPD) ou que não existe. | Recusado com "Escolha o cliente." |
| 56 | O histórico do pedido poderia ser alterado pelo próprio sistema. | O histórico só cresce: o usuário do sistema no banco não tem permissão de alterar nem apagar. |
| 57 | Observações com espaços sobrando e desconto "só com espaços" no motivo eram aceitos. | Espaços são limpos; motivo vazio é recusado. |

Testes automáticos de pedidos no servidor: 12 testes (`server/test/fase3.test.ts`). Conferido também no navegador com o servidor real: cadastro rápido, desconto, etapas, histórico e Produção sem valores.

_Fase 3 aprovada pelo Edvan em 01/12/2026 e ligada ao banco real._
## Fase 4: financeiro (protótipo)

Problemas da tela de financeiro antiga, encontrados ao montar e testar o protótipo:

| # | O que estava errado | Como ficou |
|---|---|---|
| 58 | Não havia resumo: para saber quanto entrou e saiu no mês era preciso somar na mão. | 4 cartões: recebido, pago, saldo do mês e previsão (se tudo for recebido e pago). |
| 59 | Não dava para escolher o mês: a lista misturava todos os meses. | Setas para trocar de mês e botão "Voltar para este mês". |
| 60 | Conta vencida de mês passado sumia ao olhar o mês atual. | Faixa vermelha "N contas vencidas" (de qualquer mês), que filtra só as vencidas. |
| 61 | A tela mostrava só os 30 primeiros lançamentos, sem páginas. | Páginas de 20, com "Anterior" e "Próxima". |
| 62 | Não tinha busca. | Busca por descrição, cliente ou nº do pedido. |
| 63 | O vencimento sugerido usava o horário de Londres: depois das 21h em São Luís, o formulário já vinha com a data de amanhã. | Datas sempre no horário de São Luís. |
| 64 | Categoria era texto livre: "Insumo", "insumos" e "Insumos" viravam três categorias diferentes. | Lista fixa de categorias por tipo. |
| 65 | Ao dar baixa, a data do pagamento era sempre "hoje", mesmo para algo pago ontem. | Campo "Recebido em / Pago em", que não aceita data no futuro. |
| 66 | Recebimento não se ligava ao pedido; dava para receber mais do que o pedido vale. | Campo "Pedido (opcional)": mostra total, recebido, agendado e quanto falta, e não deixa passar disso. |
| 67 | Contas fixas (aluguel, luz, salários) tinham de ser lançadas uma a uma todo mês. | "Repetir todo mês, por até 12 meses". |
| 68 | Valor como "12,345" ou "1.2.3" era aceito e virava número errado. | Valor conferido enquanto digita, com aviso no próprio campo. |
| 69 | Botão de estornar era só um ícone, sem texto (no celular não tem como saber o que faz). | Botões com texto: "Recebi", "Paguei", "Estornar", "Cancelar". |
| 70 | No celular a tabela ficava espremida. | Cada lançamento vira um cartão. |
| 71 | Sem planilha para o contador. | Botão "Planilha do mês" (abre no Excel com acentos e colunas certas). |
| 72 | Saldo negativo aparecia com a mesma cor do positivo. | Saldo negativo em vermelho com "−", positivo em verde. |
| 73 | (Achado pelo teste no GitHub.) Um teste do financeiro dependia do dia: no dia 1º do mês ainda não havia conta paga e ele falhava. | O teste usa o mês anterior, que sempre tem contas pagas. |

| 74 | (Achado pelo Edvan no celular.) "Planilha do mês" dizia "baixada", mas no protótipo publicado o download é bloqueado e nada era gerado. | O botão abre a prévia da planilha (colunas e linhas) e só diz que baixou quando baixa de verdade. No protótipo avisa que o arquivo sai no CRM instalado. |
| 75 | (Achado pelo Edvan.) No celular o botão "Novo lançamento" ficava cortado na direita. | Os botões do topo quebram de linha e ocupam a largura toda no celular. |
| 76 | (Achado pelo Edvan.) Na "Previsão do mês" o sinal "−" ficava numa linha e o valor em outra. | Sinal e valor presos na mesma linha. Teste confere numa tela de 360 px. |

Testes automáticos do financeiro: 11 testes (`e2e/fase4-financeiro.spec.ts`), no computador e no celular.

_Fase 4 aprovada pelo Edvan em 01/12/2026._

### Fase 4 ligada ao banco real (depois da aprovação)

| # | O que estava errado | Como ficou |
|---|---|---|
| 77 | O servidor devolvia as datas com hora (horário de Londres): um vencimento podia aparecer um dia antes na tela. | Datas saem como dia/mês/ano no horário de São Luís e são gravadas ao meio-dia. |
| 78 | Dois cliques em "Recebi" (ou dois PCs ao mesmo tempo) podiam dar baixa duas vezes. | Só a primeira baixa vale; a segunda recebe "já foi pago, atualize a tela". |
| 79 | Dois estornos ao mesmo tempo davam erro 500 em vez de uma mensagem clara. | O lançamento fica travado; o segundo recebe "já estornado". |
| 80 | Dois recebimentos do mesmo pedido ao mesmo tempo podiam passar do valor do pedido. | O pedido fica travado enquanto o recebimento é gravado. |
| 81 | Os dados de exemplo usavam categorias fora da lista ("Contas", "Pessoal", "Insumos"). | Mesmas categorias da tela. |
| 82 | Conta repetida no dia 31 iria para 3 de março em fevereiro. | Vai para o último dia do mês (28/02). |
| 83 | A planilha era um CSV simples. | Excel no modelo da ClubGraf aprovado pelo Edvan: logo, resumo com fórmulas, filtro, total, aba por categoria, pronto para imprimir. Baixar fica registrado na auditoria. |
| 84 | A biblioteca do Excel (exceljs) traz o pacote "uuid" com um alerta moderado de segurança. | Avaliado: o alerta só vale quando o programa passa um "buffer" para o uuid, o que o CRM não faz. Fica anotado para atualizar quando sair versão nova. |

Testes automáticos do financeiro no servidor: 11 testes (`server/test/fase4.test.ts`), incluindo cliques ao mesmo tempo. Conferido também no navegador com o servidor real: recebimento ligado a pedido, baixa de conta vencida e planilha Excel baixada e aberta.

## Fase 5: usuários e auditoria (protótipo)

Problemas das telas antigas, encontrados ao montar e testar o protótipo:

| # | O que estava errado | Como ficou |
|---|---|---|
| 85 | Mudar o perfil numa lista era imediato, sem confirmar, e desconectava a pessoa sem avisar. | Perfil muda em "Editar", com aviso de que a pessoa sai de todos os computadores. |
| 86 | Desativar não pedia confirmação. | Confirmação explicando que o histórico continua na auditoria. |
| 87 | Não dava para corrigir nome ou e-mail de um usuário. | Botão "Editar". |
| 88 | Usuário bloqueado (5 senhas erradas) só voltava gerando senha nova. | Botão "Desbloquear", que mantém a senha. |
| 89 | Não havia como tirar alguém de todos os computadores (CRM esquecido aberto, PC sumido). | Botão "Desconectar". |
| 90 | O administrador podia gerar "nova senha" para si mesmo e ficar preso na troca de senha. | Para a própria senha, só "Trocar minha senha". |
| 91 | A senha provisória não tinha botão de copiar nem aviso para não mandar por WhatsApp. | Botão "Copiar senha" e aviso. |
| 92 | Não ficava claro o que cada perfil pode fazer. | Tabela "O que cada perfil pode fazer". |
| 93 | Campos do formulário de usuário sem rótulo ligado e sem conferência de e-mail. | Rótulos ligados e aviso no próprio campo. |
| 94 | Auditoria mostrava só os 50 últimos registros, sem páginas. | Páginas de 30. |
| 95 | Na auditoria, a coluna "Registro" mostrava códigos ("order · 3f2a9c1b"). | Mostra o nome: "Pedido #1023", "Cliente Padaria Pão Quente". |
| 96 | Não dava para ver o que mudou numa ação. | Toque no registro: tabela "Antes / Depois" (CPF, telefone e senha nunca aparecem por completo). |
| 97 | Sem filtro por pessoa, por data nem busca. | Filtros "Quem", "De", "Até" e busca por cliente, pedido, e-mail ou PC. |
| 98 | Senhas erradas e bloqueios se perdiam no meio da lista. | Alertas no topo (24 h, 7 dias, LGPD, estornos) e aba "Segurança". |
| 99 | No celular, as duas telas eram tabelas espremidas. | Cartões no celular. |

Testes automáticos: 12 testes (`e2e/fase5-usuarios-auditoria.spec.ts`), no computador e no celular.

Protótipo aprovado pelo Edvan em 01/12/2026.

## Fase 5: usuários e auditoria no banco real

| # | O que estava errado | Como ficou |
|---|---|---|
| 100 | A tela nova mostra computadores conectados, último PC e data de cadastro, mas o servidor não mandava esses dados. | `GET /api/users` manda sessões ativas, último IP (vindo da auditoria) e data de cadastro, sem nenhum dado de senha. |
| 101 | O servidor não deixava corrigir nome nem e-mail. | Edição com conferência de e-mail repetido (maiúsculas e minúsculas contam como iguais). |
| 102 | Não existiam "Desbloquear" e "Desconectar" no servidor. | Rotas novas. Desbloquear só vale para quem está bloqueado de verdade, para não criar registro falso. |
| 103 | As regras "não mude o próprio perfil, não se desative, não gere nova senha para si" estavam só na tela. | O servidor recusa também, com a mesma mensagem. |
| 104 | Dois administradores tirando um ao outro ao mesmo tempo podiam deixar o sistema sem nenhum administrador. | Trava no banco (`pg_advisory_xact_lock`): um passa, o outro é recusado. Teste de concorrência. |
| 105 | Criar usuário gravava o registro inteiro na auditoria, e "usuário alterado" era gravado mesmo sem mudança. | Grava só nome, e-mail e perfil; só registra quando algo mudou de fato. |
| 106 | A auditoria do servidor só filtrava por tipo, 50 por página, mostrava códigos. | Filtros por assunto, pessoa, data (fuso de São Luís) e busca; 30 por página; nomes legíveis; alertas no topo; "antes e depois" traduzido. Índices novos no banco para continuar rápida com o tempo. |
| 107 | LGPD: depois de anonimizar um cliente, o nome antigo ainda aparecia no detalhe da auditoria e na busca. | Aparece "Removido (LGPD)" e a busca pelo nome antigo não acha nada. (O registro guardado será tratado na fase 6.) |
| 108 | Achado no teste no navegador: as janelas não fechavam com Esc e o foco do teclado se perdia ao fechar. | Esc fecha só a janela de cima e o foco volta para onde estava (vale para todas as telas). |
| 109 | Buscar "Pedido 1012" não achava; buscar pelo cliente não mostrava os pedidos dele. | Aceita "1012", "#1012" e "pedido 1012"; o nome do cliente traz também os pedidos dele. Servidor e protótipo iguais. |

Testes automáticos: 15 testes no servidor (`server/test/fase5.test.ts`), incluindo concorrência entre administradores e LGPD, e 2 testes de tela novos.

## Fase 6: backup e LGPD (protótipo)

| # | O que estava errado | Como ficou |
|---|---|---|
| 110 | Achado no teste: num sistema novo (nenhum backup ainda), a tela de Backup quebrava. | A mensagem do topo só é montada para a situação real; teste "sistema novo" cobre isso. |
| 111 | Botões vermelhos de confirmação (Desconectar, Desativar, Estornar, Anonimizar) tinham texto vermelho em fundo vermelho: o texto sumia. Vinha das fases anteriores. | Texto branco. Teste confere a cor do texto contra a do fundo. |
| 112 | A tela antiga mostrava só o último backup: sem histórico e sem dizer onde estavam as cópias. | Histórico dos últimos 14 e as três cópias (PC servidor, HD externo, Google Drive) com sinal verde ou vermelho. |
| 113 | Noite sem backup (PC servidor desligado às 22h) não aparecia em lugar nenhum. | Aparece no histórico como "Não aconteceu". |
| 114 | HD externo desconectado e disco quase cheio passavam sem aviso. | Aviso vermelho no topo e barra de espaço do disco. |
| 115 | Não dava para fazer backup na hora (antes de uma mudança grande). | Botão "Fazer backup agora", com as etapas na tela. |
| 116 | O teste semanal de restauração existia no servidor, mas ninguém via o resultado. | Cartão "Teste de restauração" com o que voltou do backup. |
| 117 | Não havia orientação de como restaurar. | "Como restaurar": passo a passo no PC servidor, com aviso de que troca todos os dados. |
| 118 | Pedidos dos clientes sobre os dados deles (LGPD) não eram registrados, nem o prazo de 15 dias. | Registro com protocolo, prazo contando e aviso de vencendo e fora do prazo. Pedido de exclusão já anonimiza ao concluir. |
| 119 | Clientes sem pedido há mais de 5 anos ficavam guardados para sempre. | Lista desses clientes para anonimizar, com confirmação. |
| 120 | Sem responsável pelos dados e sem aviso de privacidade pronto para o cliente. | Campo do responsável e aviso pronto para copiar. |
| 121 | O nome do cliente fica gravado para sempre nos registros antigos da auditoria (que não podem ser alterados). A tela já esconde, mas o dado continua guardado. | **Resolvido no banco real (ver 130).** |

Testes automáticos: 12 testes (`e2e/fase6-backup-lgpd.spec.ts`), no computador e no celular.

Protótipo aprovado pelo Edvan em 01/12/2026.

## Fase 6: backup e LGPD no banco real

| # | O que estava errado | Como ficou |
|---|---|---|
| 122 | O servidor guardava só o último backup; uma falha ia para outro lugar que ninguém via. | Tabela `backup_runs` com cada tentativa (boa ou ruim). Ela não pode ser alterada nem apagada (trava no banco). |
| 123 | Só existia uma cópia extra (HD externo **ou** Google Drive). | HD externo e Google Drive separados. O instalador pergunta as duas pastas. |
| 124 | O teste semanal de restauração não existia de verdade. | `npm run backup:verificar`: abre o backup mais novo num banco separado (`clubgraf_verificacao`) e conta clientes, pedidos e lançamentos. Tarefa do Windows aos domingos às 23h e passo novo no teste automático do GitHub. |
| 125 | O backup da tela e o das 22h podiam rodar ao mesmo tempo. | Trava por arquivo: o segundo recebe "Já tem um backup em andamento". Teste de concorrência. |
| 126 | Restaurar um backup antigo (de antes de uma atualização) falhava: as tabelas novas atrapalhavam. | O banco é esvaziado antes de restaurar, e depois o sistema se atualiza sozinho para a versão atual. Testado restaurando um backup real de 29/11. |
| 127 | Achado no teste de restauração: dois backups no mesmo minuto tinham o mesmo nome, e o segundo apagava o primeiro (o backup de segurança foi perdido assim). | Nome com segundos e nunca repetido. Um backup jamais escreve por cima de outro. Teste automático. |
| 128 | Se a restauração falhasse no meio, o banco podia ficar vazio. | Volta sozinho o backup de segurança feito antes. |
| 129 | Restaurar exigia comandos; backup trazido de outro PC não abria (senha diferente). | Atalho "Restaurar backup" na pasta C:\ClubGrafCRM: escolhe o número, digita RESTAURAR, e aceita a senha do .env antigo. |
| 130 | LGPD: o nome do cliente anonimizado continuava nos registros antigos da auditoria, inclusive dentro dos registros de pedidos e lançamentos; o próprio registro da anonimização guardava o nome antigo. | Função protegida do banco que **só consegue tirar** nome, e-mail, cidade e finais de CPF e telefone (nunca mudar nem acrescentar). A trava da auditoria continua para todo o resto. Teste confere que o nome some de tudo. |
| 131 | Anonimizar duas vezes ao mesmo tempo era possível e a data do consentimento ficava. | Trava na linha do cliente e consentimento apagado junto. |
| 132 | "Parar de receber ofertas" precisava ser feito à mão no cadastro. | Ao concluir o pedido, o cliente sai da lista de ofertas na hora. |
| 133 | Os dados de exemplo tinham um "backup ok" falso, e o painel lia esse registro. | Removido. O painel lê o histórico real de backups. |
| 134 | Erros do backup apareciam em linguagem técnica. | Mensagens simples ("Pouco espaço no disco", "Não encontrei o PostgreSQL"). O detalhe vai para o log. |
| 135 | Achado ao escrever o passo a passo: a unidade G: do Google Drive só existe com alguém logado, e o backup das 22h roda como sistema. A cópia na nuvem falharia toda noite. | Google Drive no modo "Espelhar arquivos" (pasta no C:). O instalador avisa se alguém digitar G:. |

Testes automáticos: 13 testes no servidor (`server/test/fase6.test.ts`), incluindo backup real com as 3 cópias, teste de restauração, concorrência, falha, nome repetido e LGPD na auditoria.


## Depois das 6 fases: gerador de orçamento (protótipo)

| # | O que estava errado | Como ficou |
|---|---|---|
| 136 | Achado no teste: em pedido atrasado, o prazo sugerido no orçamento vinha com data que já passou ("Até 27/11"). | Se o prazo do pedido já passou, o orçamento sugere "2 a 5 dias úteis" e a pessoa pode trocar. |
| 137 | Achado no teste no celular: "Ver orçamento completo" na página do cliente usava o layout de celular do modelo e cortava a tabela de itens. | A folha A4 aparece inteira, encolhida para caber na tela, igual ao PDF. |
| 138 | Achado pelos testes automáticos: abrir o link do cliente numa aba em que o CRM já estava aberto voltava para o painel. | O endereço do link tem rota própria e não é trocado pelo CRM. |
| 139 | O modelo usa a fonte Inter baixada do Google; no CRM da rede local (sem internet) ela pode não carregar. | O orçamento usa Segoe UI, que já vem no Windows. O visual fica o mesmo. |

## Cadastro de produtos (protótipo)

| # | O que estava errado | Como ficou |
|---|---|---|
| 140 | (Achado pelo Edvan.) Não existia tela de produtos: os preços só vinham da instalação e não dava para incluir, mudar preço ou tirar um produto. | Tela "Produtos": incluir, editar, duplicar, desativar e apagar (só se nunca foi usado), com busca e filtro por categoria. |
| 141 | A lista de produtos do pedido novo mostraria também produtos desativados. | O pedido novo só mostra produtos ativos; a tela de produtos mostra os desativados quando pedido. |
| 142 | O orçamento saía sempre com unidade "UN" e sem a descrição do material. | Cada produto tem unidade (UN, m², milheiro...) e descrição padrão, que saem no orçamento. |
| 143 | Achado pelos testes: o filtro de categoria e o campo Categoria do formulário tinham o mesmo nome para o leitor de tela. | O filtro se chama "Filtrar por categoria". |
| 144 | Mudar um preço não deixava rastro e não ficava claro se mudava pedidos antigos. | Histórico de preço no produto (quem, quando, de quanto para quanto) e aviso de que pedidos antigos continuam com o preço antigo. |
| 145 | Preço abaixo do custo passava sem aviso. | Aviso no formulário com o prejuízo por unidade e alerta vermelho na lista. |

## Produtos reais da ClubGraf (protótipo)

| # | O que estava errado | Como ficou |
|---|---|---|
| 146 | (Achado pelo Edvan.) A tela mostrava 14 produtos fictícios; ele perguntou se iam aparecer na instalação. | Os fictícios saíram. Ficaram só os 46 produtos reais que ele mandou. A instalação real começa vazia e recebe só essa lista. |
| 147 | (Pedido do Edvan.) Para editar, era preciso achar o ícone pequeno do lápis. | Cada produto tem um botão "Editar" visível, e tocar na linha também abre a edição. |
| 148 | A lista real veio sem preço, e um produto sem preço entraria no pedido como R$ 0,00. | Preço e custo podem ficar em branco. O produto aparece com "Sem preço", há um aviso com o total de produtos sem preço e um botão "Ver só os sem preço". No pedido novo ele aparece desligado, com "(sem preço)", e o sistema recusa se alguém tentar. |
| 149 | Achado pelos testes: o teste de pedido escolhia "o primeiro produto da lista", que agora pode estar sem preço. | Os testes escolhem um produto pelo nome, com preço preenchido. |
| 150 | Achado pelos testes: buscar "bone" trazia também todos os produtos da categoria "Camisas e Bonés". | Está certo (a busca olha também a categoria); o teste foi ajustado para buscar "boné truck". |
| 151 | (Achado pelo Edvan.) No pedido novo, a lista de produtos abria só com os nomes das categorias e nenhum produto para escolher. Os 46 estão sem preço, e no celular as opções desligadas somem. | A lista mostra só os produtos com preço. Um aviso explica quantos ficaram de fora e leva para Produtos. Se nenhum tem preço, o aviso fica vermelho e diz "Nenhum produto tem preço ainda". |
| 152 | No celular, a tela Produtos escondia a categoria de cada item; depois de filtrar, não dava para conferir. | A categoria aparece embaixo do nome, em letra menor. |
| 153 | (Achado pelo Edvan.) Com preço em só 1 produto, a lista do pedido mostrava só esse item e parecia defeito. O aviso ficava no alto do formulário, fora da vista no celular. | A própria lista avisa: "Escolha (só os com preço)" no topo e "45 sem preço não aparecem. Preencha em Produtos." no fim. Embaixo do campo aparece "Só 1 produto tem preço. Os outros 45 estão escondidos...". |

## Recibo de pagamento (protótipo)

| # | O que estava errado | Como ficou |
|---|---|---|
| 154 | (Pedido do Edvan.) Não existia recibo de pagamento: depois de entregar o pedido não havia comprovante para o cliente. | Botão "Recibo" no pedido Entregue. O recibo sai no visual da ClubGraf, com número próprio (0001, 0002...), valor por extenso, itens, pagamentos do Financeiro e selo "Pedido quitado" ou "Pagamento parcial". Envio por WhatsApp e e-mail (link de 30 dias) e Imprimir/PDF. |
| 155 | Achado na prévia: um pedido criado na tela e levado a Entregue ganhava pagamentos inventados pelo protótipo do Financeiro. | Só os pedidos de exemplo têm pagamentos prontos. Pedido novo só tem o que alguém lançou. |
| 156 | Recibo sem pagamento lançado sairia com R$ 0,00. | Sem pagamento, não sai recibo: aparece o aviso e, para quem é do Financeiro ou Administrador, o botão "Registrar" que dá baixa no Financeiro na hora. O Atendimento vê o aviso para pedir a baixa. |
| 157 | Se um pagamento mudasse depois de emitido, o recibo antigo ficaria com o valor errado. | Pagamentos mudaram: o próximo recibo ganha número novo e diz "substitui o recibo nº ...". Reabrir sem mudança não gasta número. |
| 158 | Achado na prévia: o campo da forma de pagamento ficava espremido ao lado do botão. | A forma fica numa linha e o botão ao lado, com o texto em cima. |

## Pacote 3: Cliente volta (protótipo)

| # | O que estava errado | Como ficou |
|---|---|---|
| 159 | (Escolha do Edvan, plano comercial.) Não dava para saber de onde vem o cliente. | Campo "Como conheceu a ClubGraf?" no cadastro e no cadastro rápido do pedido. Cartão no painel com quantos clientes de cada origem e, para Financeiro e Administrador, quanto compraram. |
| 160 | Para repetir um pedido, era preciso montar tudo de novo. | Botão "Repetir" no pedido e no histórico do cliente: abre o pedido novo com o mesmo cliente, itens e quantidades, com o preço de hoje. Produto desativado ou sem preço fica de fora, com aviso. |
| 161 | O CRM guardava o histórico, mas ninguém lembrava de oferecer de novo. | Cartão "Hora de oferecer de novo" no painel: a partir da 2ª compra do mesmo produto, calcula o ritmo do cliente e avisa 7 dias antes. Botões Oferecer (WhatsApp com mensagem pronta), Criar pedido e Não oferecer mais. Depois de oferecer, o aviso volta em 15 dias se ele não comprar. |
| 162 | Oferecer promoção a quem não autorizou fere a LGPD. | Sem autorização de promoções, o botão Oferecer fica desligado e o sistema recusa. A mensagem sempre diz como parar de receber (responder SAIR). |
| 163 | Achado pelos testes: com a busca digitada logo depois de salvar um cliente, uma resposta atrasada do servidor apagava o resultado da busca. | A tela só usa a resposta do pedido mais recente, e "recarregar" busca sempre o endereço atual. Vale para todas as telas. |
| 164 | Achado pelos testes: com 1.250 clientes, o lembrete de recompra deixava o painel lento (lia o cadastro de novo para cada cliente). | Lê o cadastro uma vez só. |
| 165 | Banco real: o cadastro de produtos só existia no protótipo. Preço e custo eram obrigatórios no banco, mas a lista real da gráfica entra sem preço. | Tabela de produtos com unidade, descrição, preço e custo opcionais, histórico de preço e regras no próprio banco (preço maior que zero, custo não negativo, prazo de 0 a 60 dias, nome sem repetir). |
| 166 | Um produto sem preço poderia entrar num pedido com total zero se alguém chamasse o servidor direto. | O servidor recusa: "ainda não tem preço. Cadastre o preço em Produtos." |
| 167 | Revisão: quem não vê o custo, ao salvar um produto, poderia apagar o custo sem querer. | O servidor mantém o custo de antes quando o usuário não tem acesso ao financeiro. |
| 168 | O histórico de preço poderia ser alterado depois. | O usuário do aplicativo no banco só consegue incluir no histórico, nunca alterar (conferido por teste). |
| 169 | A instalação nova começaria sem nenhum produto. | Script que importa os 46 produtos da gráfica (sem preço) no instalador e na atualização. Só importa se o cadastro estiver vazio: rodar de novo não traz de volta produto apagado nem mexe em preço. Um teste confere que a lista do servidor é igual à da tela. |
| 170 | Banco real: "como conheceu a ClubGraf" só existia no protótipo. | Campo de origem no cliente, aceito só da lista (na tela e no próprio banco). Editar sem mandar a origem não apaga o que estava. A exportação LGPD inclui a origem. |
| 171 | O painel de origens mostrava quanto cada origem comprou para qualquer perfil. | O valor só vem para quem vê o financeiro; os outros veem só quantidade de clientes. |
| 172 | O histórico do cliente no servidor não trazia os itens, e o botão Repetir não teria o que repetir. | Cada pedido do cliente vem com produto e quantidade. |
| 173 | Lembrete de recompra no banco real: pedido cancelado, cliente anonimizado ou produto desativado poderiam gerar aviso. | Só conta pedido entregue; cliente anonimizado e produto desativado ficam fora (conferido por teste). |
| 174 | Revisão: alguém poderia marcar "ofereci" para qualquer cliente/produto chamando o servidor direto. | O servidor só aceita marcar um lembrete que está na lista de hoje, com chave validada; marcar exige perfil que edita clientes; tudo fica na auditoria. |
| 175 | Banco real: o recibo só existia no protótipo. | Tabela de recibos com número próprio, sequencial e sem buracos (trava a numeração ao emitir). Recibo emitido não pode ser alterado no banco. |
| 176 | Achado pelos testes: dois PCs abrindo o recibo do mesmo pedido ao mesmo tempo poderiam gastar dois números. | O pedido fica travado enquanto o recibo é emitido: sai um número só (conferido com 3 aberturas simultâneas). |
| 177 | Achado pelos testes: a trava da numeração dava erro 500 (o banco devolve "vazio" e a biblioteca não sabia ler). | Trocado pelo comando que não espera resposta. |
| 178 | O recibo guardaria nome e CPF do cliente em texto aberto, fora da criptografia e da anonimização LGPD. | O recibo guarda só itens, pagamentos e totais. Nome e CPF vêm do cadastro (criptografado) na hora de mostrar; cliente anonimizado não recebe recibo. |
| 179 | Estorno de um pagamento deixava o recibo antigo valendo. | Quando os pagamentos mudam (novo recebimento ou estorno), o próximo recibo ganha número novo e diz qual substitui. |
| 180 | Sem a caixa na nuvem configurada, o envio do recibo daria erro. | O envio fica "na fila", com a mensagem pronta; quando a caixa estiver configurada, o próximo envio publica e marca a fila como enviada. |
| 181 | Banco real: o gerador de orçamento só existia no protótipo. | Tabelas de escolhas, versões (não podem ser alteradas) e envios. Mesmo orçamento = mesma versão; mudou algo = versão nova; link vence em 30 dias. Tudo na auditoria. |
| 182 | O orçamento e o recibo poderiam sair diferentes na tela, no PDF e no link (três códigos). | Um pacote único de documentos, gerado do mesmo código da tela, usado pela prévia, pelo PDF e pela página do cliente. Teste confere que a tela e o servidor calculam a mesma versão. |
| 183 | Revisão: o recibo enviado para a nuvem levava o CPF inteiro, diferente do protótipo. | CPF mascarado no recibo e no orçamento (CNPJ inteiro, é da empresa), na tela, no PDF e no link. |
| 184 | A versão do orçamento guardaria nome e CPF do cliente fora da criptografia. | Guarda só itens, valores e condições; os dados do cliente vêm do cadastro na hora. |
| 185 | Sem Gmail ou sem internet, o e-mail daria erro e se perderia. | Fica na fila; o CRM tenta de novo a cada 5 minutos, manda com o PDF anexado e marca como enviado. Dois cliques não mandam o e-mail duas vezes (um envio por vez). |
| 186 | O PDF precisaria de programa extra no PC servidor. | Usa o Microsoft Edge que já vem no Windows, em modo invisível, com perfil separado e tempo limite. Se não achar o Edge, mensagem clara para usar "Imprimir". |
| 187 | Caixa na nuvem: qualquer um poderia gravar ou ler documentos se descobrisse o endereço. | Gravar exige a chave (comparada em tempo constante). O link usa código aleatório de 128 bits. A página não carrega nada de fora, não aparece no Google e não guarda cache. Recusa PDF falso e validade acima de 31 dias. |
| 188 | Link vencido continuaria na nuvem. | Ao abrir um link vencido, a caixa apaga na hora e mostra "Este link venceu"; a limpeza diária apaga o resto (LGPD). |
| 189 | Achado pelos testes: a caixa na nuvem não compilava junto com o projeto (configuração do app Android na pasta de cima). | Configuração própria para a pasta da caixa; a verificação de tipos do projeto agora inclui a caixa. |
| 190 | LGPD: o plano prometia apagar da nuvem, na hora, os orçamentos e recibos de um cliente que pede exclusão, mas a caixa só apagava depois de 30 dias. | Ao anonimizar, os links do cliente entram numa lista e são apagados da caixa na hora (sem internet, a cada 5 minutos até conseguir). Conferido por teste: o link passa a dar "não encontrado". |
| 191 | O aviso de privacidade não falava do envio por link. | Linha nova no aviso (tela LGPD e LGPD.md): o documento fica 30 dias na nuvem, com CPF mascarado, e depois é apagado. |
| 192 | Achado pelo Edvan no celular: no campo Qtd. do novo pedido, apagar o 1 não funcionava (o campo voltava para 1 na hora) e digitar 2 virava 12. | O campo pode ficar vazio enquanto digita e só volta para 1 se sair dele vazio; tocar no campo seleciona o número para trocar de uma vez; aceita só números. Os outros campos de número (desconto, preço, custo, pagamento, entrega, prazo) foram conferidos e já deixavam apagar. Teste de tela novo, no computador e no celular. |
| 193 | Achado pelos testes (Leva 1): ao registrar a entrega, a janela de documentos pulava da aba Comprovante para a Ordem de serviço, porque a aba inicial depende da etapa e o pedido tinha acabado de virar Entregue. | Pedido Entregue também abre no Comprovante, e registrar a entrega fixa a aba. A tela de pedidos só é avisada ao fechar a janela. |
| 194 | Achado pelos testes (Leva 1): na resposta LGPD, escolher a data de hoje dava "data no futuro" de madrugada (a data era lida como meio-dia). | A data do pedido é lida como início do dia no horário de São Luís. |
| 195 | LGPD (sistema real): o comprovante de entrega guardaria para sempre o nome de quem retirou, mesmo depois de o cliente pedir exclusão. | O nome só é guardado quando é outra pessoa (o do cliente vem do cadastro), o CPF só mascarado, e anonimizar o cliente apaga o nome e o CPF de quem retirou. Conferido por teste. |
| 196 | LGPD (sistema real): os links do pedido confirmado ficariam na nuvem depois da exclusão do cliente. | Anonimizar coloca os links `c/` na lista para apagar na hora, como orçamento e recibo. A caixa na nuvem passou a aceitar o tipo `c/` e tem página própria de "link vencido". Conferido por teste e na verificação de ponta a ponta. |
| 197 | Achado na verificação de ponta a ponta: com a caixa na nuvem ou o Gmail ainda não configurados, a tela dizia "Sem internet agora" e "Internet fora do ar", o que confundiria a equipe numa instalação nova. | O servidor informa o que já está configurado e a tela diz o motivo certo ("o e-mail da gráfica ainda não foi configurado", "o envio por link ainda não foi ligado"), apontando a Parte 4 da instalação. Envios na fila aparecem como "Na fila (sai sozinho)". Vale para orçamento, recibo e pedido confirmado. |
| 198 | Pacote Vendas (protótipo): a regra de pagamento da gráfica (50% na encomenda e 50% na retirada; abaixo de R$ 150, tudo adiantado) não existia; o orçamento sempre sugeria 50%. | Regra única em `lib/payment.ts`, usada no orçamento (abaixo de R$ 150 a opção 50% fica bloqueada e o servidor corrige), na aprovação e na trava da Produção. |
| 199 | Pacote Vendas (protótipo): um pedido podia entrar em Produção sem o sinal pago. | Aprovação → Produção exige o sinal registrado no Financeiro. Só o Administrador libera sem sinal, com motivo, e o evento Aprovação → Produção continua no histórico (a ordem de serviço usa essa data). Teste de tela novo. |
| 200 | Achado pelos testes: 8 testes antigos (recibo, documentos e quadro de pedidos) levavam pedidos novos até Produção sem pagar e quebraram com a trava. Um deles também confundia o aviso verde "Sinal pago" com o aviso de etapa. | Os testes liberam a Produção como Administrador (e trocam para Atendimento quando o teste é do Atendimento); o aviso do sinal usa outra cor. Os 232 testes de tela passam. |
| 201 | Pacote Vendas (sistema real): o detalhe do motivo de perda ("achou caro, vai pensar") iria para o histórico do pedido, que não pode ser alterado; se o cliente pedisse exclusão (LGPD), o texto ficaria para sempre. | No histórico vai só o motivo escolhido ("Orçamento perdido: Preço"). O detalhe fica no funil e é apagado ao anonimizar o cliente. Conferido por teste. |
| 202 | Pacote Vendas (sistema real): pedido cancelado direto pela tela de pedidos (sem passar pelo funil) aparecia como perdido por "Desistiu", um motivo que ninguém escolheu. | Aparece como "Outro", com o motivo que a pessoa escreveu no cancelamento. Conferido por teste. |
| 203 | Pacote Vendas (sistema real): um sinal estornado no Financeiro continuaria contando como pago e liberaria a Produção. | A trava só conta receitas pagas que não foram estornadas. Conferido por teste (paga, estorna, trava de novo, paga, libera). |
| 204 | Pacote Vendas (sistema real): as mensagens de erro do funil saíam com o nome do campo na frente ("step: Cobrança inválida."). | O funil valida os dados com mensagens próprias, iguais às do protótipo. Conferido por teste. |
| 205 | Achado pelos testes: o teste antigo da Produção (fase 3) levava um pedido até Produção sem pagar e quebrou com a trava. | O teste agora confere a trava (409 com o valor e "peça ao gerente"), registra o pagamento e segue. Os 178 testes do servidor passam. |
| 206 | Pacote Preço certo (protótipo): lona e adesivo eram cobrados por unidade, sem medida, e não existia o valor mínimo de R$ 39 que a gráfica cobra. | Produto com unidade M² pede largura e altura em metros no pedido; o preço é área × preço do m² por peça, com mínimo de R$ 39 por item. A conta fica em `lib/area.ts` e é refeita no servidor (a tela só mostra). A medida vai no nome do item (pedido, orçamento, recibo e ordem de serviço). |
| 207 | Pacote Preço certo (protótipo): qualquer atendente podia dar qualquer desconto. | Botão "Dar 5%" preenche valor e motivo; acima de 5% a tela avisa e o servidor recusa, a não ser para o Administrador. Os pedidos falsos do protótipo passaram a usar 5% (antes 10%). |
| 208 | Achado pelos testes: 10 testes antigos criavam pedido de banner sem medida (agora obrigatória) e 1 dava 16% de desconto como Atendimento. Um teste procurava o nome do banner sem a medida. | Testes preenchem 1,00 × 1,00 m (mesmo valor de antes) e usam desconto de até 5%. 244 testes de tela passam. |
