# Por quanto tempo guardamos e o que fazer em caso de vazamento

Itens 12 e 28. Não substitui a revisão de um advogado.

## Tabela de retenção

| Dado | Sistema | Prazo | Como apaga |
| --- | --- | --- | --- |
| Conta, aceite e escolhas no celular | App | Até a pessoa apagar ou desinstalar | Botão "Apagar meus dados" (Mais > Meus dados) |
| Carrinho, nome e aceite no navegador | Cardápio | 90 dias sem uso | Automático ao abrir o site; botão no rodapé |
| Conversa com o assistente | Bot | 6 horas na memória | Automático; números antigos limpos a cada hora; reiniciar o bot zera tudo |
| Conversas no WhatsApp da loja | WhatsApp | Enquanto houver atendimento | **Depende de você**: apagar conversas de clientes inativos há mais de 1 ano |
| Pedidos, recibos, financeiro | CRM | 5 anos (obrigação fiscal) | Mantidos; depois anonimizados |
| Cadastro de cliente sem pedido | CRM | 5 anos sem pedido | Tela LGPD do CRM lista e anonimiza |
| Orçamento e recibo por link | CRM + Cloudflare | 30 dias | Limpeza automática (CloudPurge) |
| Relatórios de erro | Sentry | até 90 dias | Configuração do Sentry (Settings > Data retention) |
| Registro do aceite dos termos | App, cardápio, WhatsApp | Enquanto cliente + 5 anos | Junto com o cadastro |
| Autorização de promoções | App, CRM | Até a pessoa retirar | Botão no app, "SAIR" no WhatsApp, caixa no CRM |
| Backups do CRM | CRM | Ciclo do backup | Cópias antigas são substituídas |

## Roteiro de vazamento de dados (app, cardápio, bot e CRM)

Base: LGPD art. 48 e Resolução CD/ANPD nº 15/2024.

1. **Conter (na hora):** desligar o PC ou serviço afetado da internet. Trocar senhas do CRM, Gmail, Cloudflare, Meta, Anthropic, Sentry, GitHub e Expo. Gerar novas chaves (ANTHROPIC_API_KEY, WHATSAPP_TOKEN, chaves R2) e apagar as antigas.
2. **Anotar (no mesmo dia):** data e hora em que soube, o que aconteceu, quais dados, quantas pessoas, quais sistemas. Guardar prints e a Auditoria do CRM.
3. **Avaliar o risco (até 1 dia útil):** o risco é relevante se envolver CPF/CNPJ, dados financeiros, dados de criança, senhas, ou muitas pessoas, e puder causar dano (golpe, fraude, constrangimento).
4. **Comunicar (até 3 dias úteis do conhecimento), se o risco for relevante:**
   - ANPD: formulário de comunicação de incidente no site gov.br/anpd.
   - Clientes afetados: mensagem individual no WhatsApp ou e-mail, em linguagem simples, dizendo o que aconteceu, quais dados, o que já foi feito e o que a pessoa deve fazer (ex.: desconfiar de cobranças).
5. **Corrigir:** restaurar backup se houve perda (crm/docs/RESTAURAR-BACKUP.md), corrigir a falha, testar.
6. **Registrar sempre:** mesmo sem comunicar a ANPD, guardar o registro do incidente por 5 anos (Resolução 15/2024, art. 10).

Modelo de mensagem ao cliente:

> Olá, [nome]. Aqui é a ClubGraf. No dia [data] identificamos [o que aconteceu]. Os dados envolvidos foram [quais]. Já [o que fizemos]. Por cuidado, [o que a pessoa deve fazer]. Qualquer dúvida, fale com [responsável] pelo [contato]. Pedimos desculpas.
