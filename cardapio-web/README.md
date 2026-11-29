# Cardápio web ClubGraf

Página única (HTML + CSS + JS, sem instalar nada) com categorias, busca, página de produto com opções e pedido enviado pelo WhatsApp.

- `index.html`: o cardápio pronto. Abre direto no navegador e funciona no GitHub Pages.
- `images/`: fotos dos produtos (as mesmas do app).
- `src/cardapio.html`: arquivo-fonte. Edite aqui e rode `python3 cardapio-web/build.py` para gerar o `index.html`.

## Trocar preços, prazos e produtos
No `src/cardapio.html`, procure `var P = [`. Cada produto tem `opts: [[quantidade, preço], ...]` e `lead` (prazo). Os valores atuais são de exemplo.

## Publicar grátis no GitHub Pages
Settings → Pages → Branch `main`, pasta `/ (root)` → Save. O cardápio fica em `https://ed-dev26.github.io/clubgrafslz/cardapio-web/`.
