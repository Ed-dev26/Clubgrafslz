# ClubGraf — app da gráfica (Expo / React Native)

App Android (e iOS) da ClubGraf | Soluções Gráficas.

## Telas
Início (banners, categorias, "pronto rapidinho", mais pedidos, WhatsApp), Produtos/categorias, busca,
detalhe do produto (tamanho, quantidade, arte), carrinho com finalização pelo WhatsApp, pedidos com
acompanhamento de produção, avisos, menu "Mais", login/cadastro e loja (endereço, horário, como chegar).

## Rodar no celular
```bash
npm install
npx expo start        # abra com o app Expo Go no Android
```

## Gerar o app para a Play Store
```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview      # APK para testar
npx eas-cli@latest build -p android --profile production   # .aab para a Play Store
```

## Onde editar
- `src/data.ts`: produtos, preços, categorias, banners, WhatsApp, endereço e horário (dados de EXEMPLO).
- `src/theme.ts`: cores da marca.
- `assets/images/`: fotos dos produtos (hoje são recortes de baixa resolução dos posts do Instagram).
- `assets/icon.png`: ícone provisório.

## Próximos passos
- Fotos em alta resolução e logo original.
- Backend (ex.: Supabase/Firebase) para login real, pedidos e notificações push.
- Pagamento (Pix / Mercado Pago).
