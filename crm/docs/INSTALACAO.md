# Instalação no Windows (passo a passo)

São 3 computadores. Um deles vira o **PC servidor** (guarda os dados). Escolha o que fica mais tempo ligado e, de preferência, com nobreak.

> **Windows 10:** a Microsoft encerrou o suporte em outubro de 2025. No PC servidor, recomendo atualizar para o Windows 11 (se o PC aceitar) ou ativar as atualizações estendidas (ESU). Sem atualizações de segurança, o PC fica mais exposto.

## Parte 1: PC servidor (uma vez, cerca de 30 minutos)

1. **Proteja o PC**
    - Windows Update em dia.
    - Usuário do Windows com senha.
    - BitLocker ligado no disco C: (Configurações > Privacidade e segurança > Criptografia do dispositivo). No Windows 10 Home não existe BitLocker: nesse caso, guarde o PC em local seguro.
2. **Instale o Node.js 22 LTS**: baixe em nodejs.org (botão "LTS"), Avançar até o fim.
3. **Instale o PostgreSQL 17**: baixe em postgresql.org/download/windows.
    - Avance com as opções padrão.
    - Crie uma senha para o usuário `postgres` e **anote**.
    - Porta 5432. No fim, desmarque o "Stack Builder".
4. **Instale o Git e o Caddy**: abra o PowerShell e rode
    ```
    winget install Git.Git
    winget install CaddyServer.Caddy
    ```
5. **Baixe o CRM**: feche e abra o PowerShell **como Administrador** e rode
    ```
    cd C:\
    git clone https://github.com/Ed-dev26/Clubgrafslz.git ClubGrafSistema
    cd C:\ClubGrafSistema\crm
    Set-ExecutionPolicy -Scope Process Bypass
    .\windows\instalar.ps1
    ```
6. **Responda o que o instalador pedir**
    - A senha do `postgres` (passo 3).
    - A pasta da 2ª cópia do backup (HD externo ou Google Drive).
    - Seu nome e e-mail: vira o primeiro administrador. **Anote a senha provisória.**
7. **Guarde o arquivo de chaves**: o instalador avisa para copiar `server\.env` para um pendrive. Guarde o pendrive fora da gráfica. Sem ele, os backups não abrem.
8. Abra o atalho **CRM ClubGraf** na área de trabalho, entre e crie sua senha definitiva.

## Parte 2: Outros computadores (5 minutos cada)

1. No PC servidor, copie `C:\ClubGrafCRM\certificado-clubgraf.crt` para um pendrive.
2. Copie também a pasta `C:\ClubGrafSistema\crm\windows`.
3. No outro PC, coloque o certificado dentro dessa pasta `windows`.
4. Abra o PowerShell como Administrador nessa pasta e rode (troque pelo nome do PC servidor que o instalador mostrou):
    ```
    Set-ExecutionPolicy -Scope Process Bypass
    .\configurar-outro-pc.ps1 -Servidor nome-do-pc-servidor
    ```
5. Use o atalho **CRM ClubGraf** criado na área de trabalho.

## Parte 3: Usuários

Em **Usuários**, crie um login para cada pessoa com o perfil certo. O sistema mostra uma senha provisória: entregue pessoalmente. No primeiro acesso a pessoa cria a própria senha.

## Dia a dia

- O CRM liga sozinho com o PC servidor. Se o PC servidor estiver desligado, os outros não acessam.
- O backup roda todo dia às 22h. Se o PC estiver desligado nesse horário, roda quando ligar. O Dashboard mostra **"Backup ok"** ou um alerta vermelho.
- Para atualizar para uma versão nova: PowerShell como Administrador em `C:\ClubGrafSistema\crm` e rode `.\windows\atualizar.ps1`. Se algo falhar, ele volta sozinho para a versão anterior.

## Se algo der errado

| Sintoma | O que fazer |
| --- | --- |
| "Sem conexão com o servidor do CRM" | Confira se o PC servidor está ligado e na mesma rede |
| Aviso de "conexão não segura" | O certificado não foi instalado neste PC (Parte 2) |
| Tela com código **E-XXXXXX** | Anote o código e envie ao suporte; ele aparece em `C:\ClubGrafCRM\logs\crm.log` |
| Alerta vermelho de backup | Confira se o HD externo está conectado; rode `npm run backup` em `crm\server` |
