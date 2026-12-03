# LGPD no CRM ClubGraf

Orientação prática. Não substitui um parecer jurídico.

## Como o sistema ajuda

| Obrigação | Onde no CRM |
| --- | --- |
| Coletar só o necessário | Cadastro pede nome, contato, documento e cidade |
| Base legal | Cada cliente tem base legal registrada (padrão: execução de contrato) |
| Consentimento para marketing | Caixa "autorizou promoções" com data registrada |
| Acesso e portabilidade | Clientes > abrir cadastro > Exportar dados (arquivo JSON) |
| Exclusão | Clientes > abrir cadastro > Anonimizar (pedidos e valores ficam, sem dados pessoais) |
| Segurança | Criptografia, perfis, auditoria, backup (ver SEGURANCA.md) |
| Registro de acesso | Auditoria registra consultas, exportações e anonimizações |

Dados fiscais (pedidos e valores) são mantidos pelo prazo legal de 5 anos.

## Tarefas da gráfica

- [ ] Indicar o encarregado de dados (hoje: o administrador do sistema) e um contato para clientes.
- [ ] Publicar o aviso de privacidade abaixo no balcão, no cardápio web e no app.
- [ ] Cada funcionário com login próprio; desativar o login de quem sair da empresa no mesmo dia.

## Modelo de aviso de privacidade

> **Como a ClubGraf usa seus dados**
> Usamos seu nome, telefone, e-mail, CPF/CNPJ e endereço apenas para fazer, entregar e cobrar seu pedido e emitir recibos. Só enviamos promoções se você autorizar. Seus dados ficam protegidos no nosso sistema e não são vendidos nem repassados. Orçamentos e recibos enviados por link ficam 30 dias num armazenamento seguro na internet (com o CPF mascarado) e depois são apagados. Você pode pedir uma cópia, correção ou exclusão dos seus dados a qualquer momento pelo WhatsApp da loja ou pelo e-mail [contato]. Encarregado de dados: [nome].

## Roteiro de incidente (vazamento ou perda de dados)

1. **Conter:** desligue o PC afetado da rede; troque as senhas dos administradores; desative usuários suspeitos.
2. **Entender:** veja a Auditoria (quem, quando, de qual computador) e o arquivo `C:\ClubGrafCRM\logs\crm.log`.
3. **Recuperar:** se houver perda, restaure o último backup bom (RESTAURAR-BACKUP.md).
4. **Avaliar o risco:** dados de quantos clientes? Documentos ou só nomes?
5. **Comunicar:** se houver risco relevante aos clientes, comunique a ANPD e os clientes afetados em até 3 dias úteis (Resolução CD/ANPD nº 15/2024).
6. **Registrar:** guarde o que aconteceu e o que foi feito, mesmo que não precise comunicar.
