# Restaurar um backup

Use quando o banco tiver um problema ou o PC servidor for trocado. **Restaurar substitui os dados atuais** pelos do backup. Antes de restaurar, o sistema faz um backup do estado atual, para você poder voltar.

## Mesmo PC

1. Abra o PowerShell como Administrador.
2. Pare o CRM: `Stop-ScheduledTask -TaskName 'ClubGraf CRM'`
3. Veja os backups: `dir C:\ClubGrafCRM\backups`
4. Restaure (troque pelo nome do arquivo):
    ```
    cd C:\ClubGrafSistema\crm\server
    npm run restore -- "C:/ClubGrafCRM/backups/crm_2026-11-29_2200.cgbk" --confirmar
    npm run db:grants
    ```
5. Ligue o CRM: `Start-ScheduledTask -TaskName 'ClubGraf CRM'`

## PC novo (o servidor queimou ou foi trocado)

1. Faça a **Parte 1** da instalação no PC novo, mas antes do passo 5 copie o `.env` do pendrive para `C:\ClubGrafSistema\crm\server\.env`.
2. Copie o backup mais recente do HD externo ou do Google Drive.
3. Siga os passos de "Mesmo PC" acima.

Sem o `.env` original (DATA_KEY e BACKUP_PASSWORD), o backup não abre. Por isso ele fica no pendrive guardado.
