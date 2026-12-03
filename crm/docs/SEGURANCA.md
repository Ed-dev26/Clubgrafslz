# Segurança do CRM

| Risco | Proteção |
| --- | --- |
| Senha vazada do banco | Senhas com Argon2id (m=19 MiB, t=2), nunca em texto; senha forte obrigatória |
| Adivinhar senha | Bloqueio de 15 min após 5 erros; limite de 10 tentativas por minuto por computador; mesma mensagem para e-mail inexistente |
| Sessão roubada | Cookie HttpOnly, SameSite=Strict, Secure; só o hash do token fica no banco; expira com 30 min parado ou 8 h |
| Site malicioso agindo em seu nome (CSRF) | Cookie SameSite=Strict + cabeçalho obrigatório em toda alteração |
| Funcionário vendo o que não deve | Perfis conferidos no servidor em toda chamada; Produção não vê dados pessoais nem valores |
| Alguém apagar rastro | Auditoria somente inclusão, garantida por gatilho no banco e por permissão do usuário do sistema |
| Sumir dinheiro do caixa | Lançamentos não podem ser apagados; pago não muda de valor; correção só por estorno com motivo |
| Cópia do banco ou do backup | CPF/CNPJ e telefone criptografados (AES-256-GCM); backup criptografado com senha; BitLocker no disco |
| Ataque pela rede | Node só escuta em 127.0.0.1; acesso apenas via HTTPS (Caddy); firewall só na rede privada; cabeçalhos de segurança (CSP, X-Frame-Options) |
| Dados inválidos ou injeção | Validação com Zod em toda entrada; Prisma com consultas parametrizadas; React escapa o conteúdo |
| Perder tudo | Backup diário criptografado, testado a cada execução (abre e lê), 2ª cópia fora do PC, restauração documentada |
| Atualização quebrar | Testes automáticos no GitHub; atualizador faz backup antes e volta sozinho se falhar |

## Usuários do banco

- `clubgraf_owner`: dono das tabelas. Usado só em migrações, backup e restauração.
- `clubgraf_app`: usado pelo sistema. Pode ler, incluir e alterar. **Não** pode apagar clientes, lançamentos ou auditoria, nem alterar a auditoria.

## Próximos reforços planejados

- Verificação em duas etapas (aplicativo autenticador) para administradores.
- Fechamento de mês que trava alterações no período.
- Alerta no Dashboard quando o backup falhar 2 dias seguidos.
