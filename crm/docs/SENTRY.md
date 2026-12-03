# Sentry no CRM (avisos de erro)

O Sentry (sentry.io) avisa quando o CRM dá erro, com o código `E-XXXXXX` que aparece na tela.

## Ligar
No arquivo `.env` do PC servidor (`C:\ClubGrafCRM\server\.env`):
```
SENTRY_DSN="cole aqui o DSN do projeto clubgraf-crm"
SENTRY_DSN_WEB="pode ser o mesmo DSN"
```
Reinicie o serviço do CRM. Vazio = desligado (o CRM funciona igual).

## Importante
- O CRM roda na rede local. Os avisos só chegam ao Sentry se o **PC servidor tiver internet**. Sem internet, o erro fica só no log (`logs/crm.log`) e nada trava.
- As telas não acessam a internet: mandam o erro para o servidor do CRM (`/api/monitoramento/envio`), que repassa ao sentry.io. Só o DSN configurado é aceito.

## LGPD: o que NÃO é enviado
Usuário, IP, nome do PC, cookies, cabeçalhos, corpo das requisições, parâmetros de URL, dados do banco e variáveis.
E-mail, telefone, CPF/CNPJ e endereço do banco são apagados das mensagens. Mensagens do Prisma ficam só com a primeira linha (sem os dados da consulta).
No sentry.io, ative também: Settings → Security & Privacy → **Prevent Storing of IP Addresses** e **Data Scrubber**.
