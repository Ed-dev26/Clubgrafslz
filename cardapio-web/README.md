# Cardápio web ClubGraf

Página única (HTML + CSS + JS, sem instalar nada) com categorias, busca, página de produto com opções e pedido enviado pelo WhatsApp.

- `index.html`: o cardápio pronto. Abre direto no navegador e funciona no GitHub Pages.
- `images/`: fotos dos produtos (as mesmas do app).
- `src/cardapio.html`: arquivo-fonte. Edite aqui e rode `python3 cardapio-web/build.py` para gerar o `index.html`.

## Trocar preços, prazos e produtos
No `src/cardapio.html`, procure `var P = [`. Cada produto tem `opts: [[quantidade, preço], ...]` e `lead` (prazo). Os valores atuais são de exemplo.

## Publicar grátis no GitHub Pages
Settings → Pages → Branch `main`, pasta `/ (root)` → Save. O cardápio fica em `https://ed-dev26.github.io/clubgrafslz/cardapio-web/`.

## Termos, privacidade e dados da empresa
- Os textos ficam em `../legal/textos.json` e os dados da empresa em `../legal/empresa.json` (os mesmos usados no app).
- `python3 cardapio-web/build.py` gera `termos.html`, `privacidade.html`, `trocas.html` e `empresa.html`, com link no rodapé do cardápio.
- Campo vazio aparece como **[a preencher]** e o build avisa. Preencha CNPJ, endereço, e-mail e o responsável pelos dados antes de divulgar.
- O carrinho, o nome e o aceite ficam só no navegador e expiram após 90 dias sem uso. O rodapé tem "Apagar meus dados deste navegador".
- As fontes ficam em `fonts/` (licença SIL OFL 1.1): o site não chama o Google Fonts.
