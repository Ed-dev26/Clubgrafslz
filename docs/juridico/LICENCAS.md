# Licenças de código aberto

Item 21. Conferido nos arquivos package-lock.json em 04/12/2026 (só dependências usadas em produção).

| Sistema | Pacotes | Licenças |
| --- | --- | --- |
| App | 545 | MIT 482, ISC 27, MPL-2.0 12, BSD 8, Apache-2.0 4, outras permissivas |
| Bot do WhatsApp | 8 | MIT 5, Apache-2.0 2, Unlicense 1 |
| CRM | 387 | MIT 320, ISC 32, BSD 9, Apache-2.0 5, OFL-1.1 2, outras permissivas |
| Cardápio | 0 (sem npm) | Fontes Bricolage Grotesque e Inter: SIL OFL 1.1 (texto em cardapio-web/fonts/) |

**Nenhuma dependência GPL ou AGPL obrigatória.** Pontos para saber:

| Pacote | Licença | O que significa |
| --- | --- | --- |
| node-forge (app, ferramenta de build) | BSD-3-Clause **ou** GPL-2.0 | Você escolhe a BSD. Sem obrigação |
| jszip (CRM, planilhas) | MIT **ou** GPL-3.0 | Você escolhe a MIT. Sem obrigação |
| lightningcss (app, ferramenta de build) | MPL-2.0 | Só obriga a abrir o código se você **alterar** esse pacote. Não alteramos |
| sentry CLI (CRM, envio de source maps no build) | FSL-1.1 (vira Apache-2.0 em 2 anos) | Pode usar à vontade; só não pode criar um produto concorrente do Sentry com ele |
| caniuse-lite (app, build) | CC-BY-4.0 | Dados; atribuição já vai no pacote |
| buffers (CRM, dentro do leitor de planilhas) | Sem licença no package.json; o repositório do autor declara MIT | Baixo risco |
| Ionicons (ícones do app) | MIT | Sem obrigação além de manter o aviso |

Se você vender o CRM para outras empresas (plano em memória do projeto), nada disso impede, desde que os avisos de licença acompanhem o sistema instalado (eles já ficam dentro de node_modules).
