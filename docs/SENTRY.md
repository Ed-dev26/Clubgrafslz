# Sentry (avisos de erro) no app e no cardápio

O Sentry avisa por e-mail quando o app ou o cardápio dão erro no celular de um cliente. Plano grátis.
Sem DSN, tudo continua funcionando e nada é enviado.

## 1. Criar a conta e os projetos (uma vez)
1. Entre em sentry.io e crie a conta grátis (plano Developer).
2. Crie 3 projetos:
   - `clubgraf-app`: plataforma **React Native**
   - `clubgraf-cardapio`: plataforma **Browser JavaScript**
   - `clubgraf-crm`: plataforma **Node.js**
3. Em cada projeto: Settings → Client Keys (DSN) → copie o DSN (começa com `https://`).
4. Em Settings → Security & Privacy da organização: ligue **Prevent Storing of IP Addresses** e **Data Scrubber**.

## 2. App
No expo.dev → projeto edsev → Environment variables → Add:
- Nome `EXPO_PUBLIC_SENTRY_DSN`, valor = DSN do `clubgraf-app`, ambientes **preview** e **production**, visibilidade **Plain text**.
Depois faça um build novo (o DSN entra no build).

O envio dos "source maps" está desligado (`SENTRY_DISABLE_AUTO_UPLOAD` no `eas.json`) para o build nunca falhar por falta de token. Os erros chegam igual, só que com o código minificado.

## 3. Cardápio
Em `cardapio-web/src/cardapio.html`, troque `var SENTRY_DSN = '';` pelo DSN do `clubgraf-cardapio` e rode `python3 cardapio-web/build.py`.

## 4. CRM
Veja `crm/docs/SENTRY.md`. Só funciona se o PC servidor tiver internet.

## LGPD
Nunca é enviado: usuário, IP, cookies, cabeçalhos, textos digitados, parâmetros de links (ex.: o texto do pedido no WhatsApp) e logs do console.
E-mail, telefone e CPF/CNPJ são apagados das mensagens de erro antes de sair do aparelho.
