# Revisão jurídica: LGPD e Código de Defesa do Consumidor

Feita em 04/12/2026 no app Android, no cardápio da internet, no bot do WhatsApp e no CRM da ClubGraf.
**Isto não substitui a revisão de um advogado.** Os textos legais estão em linguagem simples e precisam da leitura dele antes de publicar.

Onde fica cada coisa:
- Textos (termos, privacidade, trocas, dados da empresa): `legal/textos.json`. Dados da empresa: `legal/empresa.json`. O app e o cardápio usam os mesmos arquivos.
- Fornecedores e SDKs: [FORNECEDORES-E-SDKS.md](FORNECEDORES-E-SDKS.md). Licenças: [LICENCAS.md](LICENCAS.md). Retenção e vazamento: [RETENCAO-E-INCIDENTES.md](RETENCAO-E-INCIDENTES.md).
- Link da política para a Play Store (depois do merge): `https://ed-dev26.github.io/Clubgrafslz/cardapio-web/privacidade.html`

## O que mudou em cada item

1. **Aceite antes do cadastro.** App: o cadastro tem a caixa "Li e aceito os Termos de uso e a Política de privacidade", desmarcada, com links. Quem compra sem conta (app e cardápio) marca a mesma caixa no carrinho antes de enviar o pedido.
2. **Data, hora e versão do aceite.** O app guarda versão dos termos, versão da política, data e hora, e um histórico só de inclusão. A mesma linha ("Aceite: Termos v1.0 e Privacidade v1.0 em 04/12/2026 11:19") vai dentro da mensagem do pedido no WhatsApp, então a prova fica também na conversa da loja. O cardápio faz igual. Limite: não há servidor; quando o cardápio for ligado ao CRM, o aceite deve ser gravado lá.
3. **Idade.** O cadastro pergunta "Tenho 18 anos ou mais". O app não tem conteúdo adulto, então a pergunta basta.
4. **Menores de 12 anos.** O app não aceita cadastro de quem tem menos de 18 e orienta a pedir para um dos pais ou responsável, então não coleta dado de criança. Também tirei a foto das etiquetas, que mostrava o nome completo e a escola de uma criança.
5. **Aceite separado para marketing.** Caixa própria, desmarcada, com texto exato e versão guardados. Dá para desligar em Mais > Meus dados, ou mandando SAIR no WhatsApp (o bot avisa o dono). O CRM já tinha "autorizou promoções" com data e bloqueia o envio do Pacote "Cliente volta" sem autorização.
6. **Campos que não eram usados.** Saíram do cadastro: senha, "WhatsApp ou e-mail", "Entrar", "Esqueci minha senha" e o botão "Continuar com Google", que não fazia login de verdade. O cadastro pede só o nome.
7. **Cookies e rastreadores.** Não há cookies nem rastreadores de publicidade ou estatística. O único envio a terceiro sem necessidade era o Google Fonts no cardápio: as fontes agora ficam no próprio site. Sem rastreador não precisa de banner. A regra para o futuro está no documento de fornecedores.
8. **SDKs.** Lista do que cada um coleta em FORNECEDORES-E-SDKS.md. Nenhum SDK sem uso para tirar além do Google Fonts.
9. **IA e treino.** O bot avisa no menu que é inteligência artificial e que pode errar, e o 4 fala com uma pessoa sem IA. Pelos termos comerciais da Anthropic, o conteúdo da API não treina modelos. A política diz isso e diz que a ClubGraf não treina IA com dados de clientes.
10. **Baixar e apagar os próprios dados.** App: nova tela Mais > Meus dados e privacidade, com "Baixar meus dados", "Apagar meus dados" (com confirmação), "Pedir cópia à ClubGraf" e "Pedir exclusão à ClubGraf". Cardápio: "Apagar meus dados deste navegador" no rodapé. Bot: palavra PRIVACIDADE. CRM: já tinha exportar e anonimizar.
11. **Senhas e chaves.** CRM: senhas com Argon2id. O `.gitignore` não ignorava `.env` (só `.env*.local`), então a chave da Anthropic e o token do WhatsApp do bot podiam ir para o GitHub por engano: corrigido. Procurei chaves no histórico inteiro do repositório: nada encontrado. O app não tem mais senha.
12. **Roteiro de vazamento.** RETENCAO-E-INCIDENTES.md, valendo para os 4 sistemas, com prazo de 3 dias úteis e modelo de mensagem.
13. **Renovação automática.** Não se aplica: não há assinatura nem cobrança no app (conferido no código). Os termos dizem isso.
14. **Cancelar assinatura.** Não se aplica, pelo mesmo motivo.
15. **Reembolso e 7 dias.** Nova "Política de trocas, devoluções e arrependimento", com link no carrinho, no rodapé e no menu Mais. O bot entende ARREPENDIMENTO e avisa o dono.
16. **Preço total.** O carrinho mostra "Total dos produtos", diz que a retirada é grátis e sem outras taxas, que o frete é informado antes de pagar, e a regra de pagamento (50% + 50%, ou 100% abaixo de R$ 150). Enquanto os preços forem de exemplo, aparece um aviso amarelo no produto e no carrinho.
17. **Avaliação falsa.** Não havia nota nem depoimento. Tirei o que imitava dados reais: "Mais vendido", a seção "Mais pedidos", os 3 pedidos fictícios que apareciam como se fossem do cliente, o aviso "Seu pedido #1042 entrou em produção" e o botão "Avalie-nos" que não fazia nada. A aba Pedidos agora explica que o acompanhamento é pelo WhatsApp.
18. **Promessas sem prova.** Tirei "Pronto na hora", "imprima enquanto espera", "resistentes à água" e "fontes no design oficial". O prazo agora tem asterisco: conta a partir da aprovação da arte e do sinal.
19. **Selos.** Não se aplica: nenhum selo (SOC 2, ISO, "site seguro") nos 4 sistemas.
20. **Tempo no ar.** Nada prometia. Os termos dizem que o app é gratuito e sem garantia de funcionar sem interrupção.
21. **Licenças.** LICENCAS.md: nenhuma GPL ou AGPL obrigatória. Duas são "GPL ou outra" e vale a permissiva.
22. **Fornecedores.** Tabela em FORNECEDORES-E-SDKS.md com o contrato de tratamento de dados de cada um.
23. **Lista pública de fornecedores.** Está na política de privacidade, em "Com quem compartilhamos".
24. **Canal de denúncia.** Clientes não publicam conteúdo no app, mas mandam artes. Criei: Mais > "Denunciar conteúdo ou direito autoral", a palavra DENÚNCIA no bot, e a cláusula "Sua arte e direitos autorais" nos termos.
25. **Contato de privacidade.** Lugar pronto na política, em "Dados da empresa" e no rodapé. Falta o nome e o contato (aparecem como [a preencher]). Empresa de pequeno porte não precisa nomear encarregado, mas precisa ter um canal (Resolução CD/ANPD 2/2022, art. 11).
26. **Nome, CNPJ, endereço e contato.** Lugar pronto no rodapé do cardápio, em `empresa.html` e no app (Mais > Dados da empresa). Faltam os dados.
27. **Português e link no rodapé.** Tudo em português. Cardápio: links no rodapé e nas 4 páginas legais. App: links no rodapé do Início e do Mais, no cadastro e no carrinho.
28. **Prazo de guarda.** Tabela em RETENCAO-E-INCIDENTES.md. Automático: cardápio apaga após 90 dias sem uso; bot limpa números antigos a cada hora; CRM anonimiza após 5 anos e apaga links após 30 dias.
29. **Padrões enganosos.** Não havia contagem regressiva. Saíram o botão Google falso, o "Avalie-nos" sem ação e os pedidos fictícios. Cancelar e apagar têm o mesmo destaque que confirmar, e promoções vem desmarcada.
30. **Conteúdo gerado por IA.** O bot avisa que é IA no primeiro contato. No app e no cardápio não há imagem ou texto apresentado como IA.
31. **Direito de uso.** Fontes (SIL OFL) e ícones (MIT) estão liberados. Tirei 3 fotos de risco: etiquetas (personagem Mario e nome de criança), camisa de clube (escudo do Flamengo) e troféu (nomes reais de professores). Esses produtos agora usam a ilustração padrão.
32. **Acessibilidade.** Cinza dos textos escurecido (contraste 5,2:1). Botão do WhatsApp com texto escuro (o branco no verde tinha 2:1). Os botões, ícones, imagens, abas e caixas de marcar agora têm nome para o leitor de tela. O cardápio já funcionava por teclado.
33. **Descadastro em e-mail de marketing.** Não se aplica: nenhum sistema manda e-mail de marketing (o CRM manda só orçamento e recibo). As promoções são pelo WhatsApp, com SAIR. Se um dia houver e-mail de marketing, ele precisa do link.
34. **Conferência.** Veja "Testes" abaixo.

## Testes feitos

- App: TypeScript sem erros; bundle Android (`expo export --platform android`) e web gerados; fluxo testado no navegador com Playwright: cadastro bloqueia sem nome, idade e aceite; promoções começa desmarcada; dados salvos com versão e hora; carrinho não envia sem aceite e envia a linha de aceite; apagar limpa tudo; nenhum erro no console.
- Cardápio: sem nenhuma chamada a site externo; pedido bloqueado sem aceite; aceite gravado e incluído na mensagem; "apagar" limpa; dados com 91 dias são apagados ao abrir; nenhum erro no console.
- Bot: TypeScript sem erros; simulação de oi, SAIR, PRIVACIDADE, ARREPENDIMENTO e DENÚNCIA: cada um responde e avisa o dono.
- Falta: build Android release (APK) no expo.dev para testar as abas no celular, como sempre.

## Tabela final

| # | Item | Sistema | Situação |
| --- | --- | --- | --- |
| 1 | Caixa de aceite antes do cadastro | App, cardápio | Feito |
| 2 | Registrar data, hora e versão do aceite | App, cardápio | Feito |
| 3 | Pergunta de idade | App | Feito |
| 4 | Consentimento dos pais para menores de 12 | App | Feito (não coleta dados de menores) |
| 5 | Aceite separado para marketing | App, CRM, bot | Feito |
| 6 | Tirar campos não usados | App | Feito |
| 7 | Bloquear rastreadores e cookies | Cardápio | Feito (não há; Google Fonts tirado) |
| 8 | Revisar SDKs | Todos | Feito |
| 9 | Não treinar IA com dados | Bot | Feito |
| 10 | Baixar e apagar os próprios dados | App, cardápio, bot, CRM | Feito |
| 11 | Senhas com hash e chaves fora do repositório | Todos | Feito |
| 12 | Roteiro de vazamento | Todos | Feito |
| 13 | Aviso de renovação automática | — | Não se aplica |
| 14 | Cancelar assinatura no app | — | Não se aplica |
| 15 | Política de reembolso com 7 dias | App, cardápio, bot | Feito (revisar com advogado) |
| 16 | Preço total antes do pagamento | App, cardápio | Feito; **depende de você**: preços reais |
| 17 | Tirar avaliação falsa | App, cardápio | Feito |
| 18 | Tirar promessas sem prova | App, cardápio | Feito; **depende de você**: confirmar especificações |
| 19 | Tirar selos | — | Não se aplica |
| 20 | Não prometer tempo no ar | App, cardápio | Feito |
| 21 | Licenças de código aberto | Todos | Feito |
| 22 | Lista de fornecedores para contrato | Todos | Feito; **depende de você**: aceitar os contratos |
| 23 | Fornecedores na política | Política | Feito |
| 24 | Canal de denúncia | App, bot, termos | Feito |
| 25 | Contato de privacidade | Todos | **Depende de você**: nome e contato |
| 26 | Nome, CNPJ, endereço e contato | App, cardápio | **Depende de você**: dados da empresa |
| 27 | Políticas em português com link no rodapé | App, cardápio | Feito |
| 28 | Prazo de guarda e apagamento | Todos | Feito; **depende de você**: limpar conversas antigas do WhatsApp |
| 29 | Tirar padrões enganosos | App | Feito |
| 30 | Avisar conteúdo de IA | Bot | Feito |
| 31 | Direito de uso de imagens, fontes e textos | App, cardápio | Feito em parte; **depende de você**: autorização escrita da ClubGraf |
| 32 | Acessibilidade básica | App, cardápio | Feito |
| 33 | Descadastro em e-mail de marketing | — | Não se aplica |
| 34 | Conferir cada mudança | Todos | Feito; **depende de você**: testar o APK |

## O que depende de você

1. Preencher `legal/empresa.json`: razão social, CNPJ, endereço completo com CEP, e-mail, nome e contato de quem responde pelos dados.
2. Trocar os preços e prazos de exemplo pelos reais e mudar `PRICES_ARE_EXAMPLES` para `false` em `src/data.ts`. Confirmar com a gráfica: "Couché 300g, 4x4 cores", "tecido de qualidade", "fotos duráveis", "qualidade profissional".
3. Pegar autorização escrita da ClubGraf para usar o logo e as fotos do Instagram. Conferir se as fotos de "Fotografias" e "Impressão de Fotos" são de banco de imagens com licença.
4. Aceitar os contratos de tratamento de dados (Meta, Anthropic, Sentry, Google, Cloudflare, GitHub) e ligar "não guardar IP" no Sentry.
5. Na Play Store: usar o link da política acima e preencher "Segurança dos dados" com: nome (opcional), sem localização, sem contatos, sem pagamento, erros do app (Sentry), nada compartilhado para publicidade.
6. Pedir ao advogado para revisar os 4 textos, principalmente o arrependimento em produto personalizado (o CDC não tem exceção expressa, e os tribunais divergem) e a devolução do sinal.
