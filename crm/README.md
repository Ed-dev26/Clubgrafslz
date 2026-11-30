# CRM ClubGraf

Sistema interno da gráfica para **clientes, pedidos e financeiro**, instalado num PC da empresa e usado pelos outros computadores da rede pelo navegador (atalho na área de trabalho). Mesmas cores e estilo do app ClubGraf.

![Dashboard](docs/telas/02-dashboard.jpg)

## O que já tem

| Tela | O que faz |
| --- | --- |
| Dashboard | Faturamento do mês, resultado, a receber, a pagar, ticket médio, receitas x despesas (6 meses), pedidos por etapa, formas de pagamento, melhores clientes, vencimentos, status do backup |
| Clientes | Cadastro PF/PJ com CPF/CNPJ validado e criptografado, busca, histórico, consentimento LGPD, exportar e anonimizar dados |
| Pedidos | Quadro do orçamento à entrega; preço sempre vem da tabela de produtos |
| Financeiro | Receitas e despesas, baixa de pagamento, cancelamento e estorno com motivo (nada é apagado) |
| Usuários | Perfis Administrador, Financeiro, Atendimento e Produção; senha provisória com troca obrigatória |
| Auditoria | Quem fez o quê, quando e de qual computador; protegida no banco contra alteração |
| Backup e LGPD | Situação do backup e proteções ativas |

Todos os dados da base atual são **fictícios** (gerados por `npm run db:seed`).

## Arquitetura

- **Servidor:** Node.js 22 + Fastify + TypeScript, validação com Zod.
- **Banco:** PostgreSQL 17 com Prisma (migrações versionadas em `server/prisma/migrations`).
- **Telas:** React + Vite + Recharts, fontes embutidas (funciona sem internet).
- **Rede:** Caddy na frente com HTTPS e certificado interno; o Node só escuta em `127.0.0.1`.
- **Windows:** tarefas agendadas iniciam o CRM e o HTTPS com o PC e fazem o backup às 22h.

## Segurança (resumo)

Veja [docs/SEGURANCA.md](docs/SEGURANCA.md). Senhas com Argon2id, bloqueio após 5 erros, sessão com expiração, proteção CSRF, cabeçalhos de segurança, CPF/telefone criptografados (AES-256-GCM), dinheiro em centavos, auditoria imutável e lançamentos que não podem ser apagados (gatilhos no próprio banco), usuário do banco com permissões mínimas.

## Comandos

```bash
npm install            # dentro da pasta crm
npm run db:migrate     # cria/atualiza as tabelas e aplica permissões
npm run db:seed        # dados de exemplo (bloqueado em produção)
npm run dev            # servidor (porta 3000) + telas (porta 5173)
npm test               # testes automáticos (precisa do PostgreSQL)
npm run build          # gera a versão de produção
npm run backup         # backup criptografado agora
```

Usuários de exemplo (senha `Demo2026clubgraf`): `admin@`, `financeiro@`, `atendimento@`, `producao@clubgraf.local`.

## Documentos

- [Instalação passo a passo no Windows](docs/INSTALACAO.md)
- [Restaurar um backup](docs/RESTAURAR-BACKUP.md)
- [LGPD: aviso de privacidade e roteiro de incidente](docs/LGPD.md)
- [Segurança](docs/SEGURANCA.md)

## Protótipo (modo de teste com dados falsos)

Cada fase do CRM é mostrada primeiro como protótipo, sem banco de dados, para aprovação.

```bash
cd web && npm run mock        # abre o protótipo em http://localhost:5173
npm run build:mock            # gera a versão estática em web/dist-mock
```

O botão amarelo "Protótipo" no canto troca o cenário (backup atrasado, mês no prejuízo, sistema novo, servidor desligado, rede lenta). Esse código não entra na versão real. Erros encontrados em cada fase: [docs/ERROS-ENCONTRADOS.md](docs/ERROS-ENCONTRADOS.md).

## Testes automáticos

- `npm test`: testes do servidor e do banco (precisa do PostgreSQL).
- `npm run test:telas`: abre o CRM num navegador (computador e celular) e testa as telas como um funcionário. Usa o protótipo, então não precisa de banco.

Os dois rodam sozinhos no GitHub a cada envio de código (aba **Actions**, "CRM - testes"). Se algum falhar, o relatório das telas fica para baixar em "relatorio-telas".
