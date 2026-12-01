# Restaurar um backup

Use quando o banco tiver um problema ou o PC servidor for trocado. **Restaurar troca todos os dados atuais** pelos do backup. Antes, o sistema faz sozinho um backup de segurança do estado atual. Se a restauração falhar no meio, ele volta esse backup de segurança.

## Mesmo PC

1. No PC servidor, abra a pasta `C:\ClubGrafCRM`.
2. Clique com o botão direito em **Restaurar backup** e escolha **Executar como administrador**.
3. Escolha o número do backup (o nome tem a data e a hora, ex.: `crm_2026-11-29_220000.cgbk`). Para um arquivo do HD externo ou do Google Drive, digite **O** e cole o caminho.
4. Se o backup veio de outro PC, digite a senha do backup (`BACKUP_PASSWORD` do `.env` guardado no pendrive). Senão, só Enter.
5. Digite **RESTAURAR** para confirmar.
6. O sistema para o CRM, restaura, atualiza o banco para a versão atual e liga o CRM de novo.
7. Abra o CRM nos outros computadores.

## PC novo (o servidor queimou ou foi trocado)

1. Faça a **Parte 1** da instalação no PC novo, mas antes de rodar o instalador copie o `.env` do pendrive para `C:\ClubGrafSistema\crm\server\.env`.
2. Copie o backup mais recente do HD externo ou do Google Drive.
3. Siga os passos de "Mesmo PC" acima.

Sem o `.env` original (DATA_KEY e BACKUP_PASSWORD), o backup não abre e os CPFs não podem ser lidos. Por isso ele fica no pendrive guardado fora da gráfica.

## Pelo PowerShell (suporte)

```
cd C:\ClubGrafSistema\crm\server
npm run restore -- "C:/ClubGrafCRM/backups/crm_2026-11-29_220000.cgbk" --confirmar
```
