<#
  Instalador do CRM ClubGraf no PC SERVIDOR (Windows 10/11).
  Rode no PowerShell como Administrador, dentro da pasta crm:
      Set-ExecutionPolicy -Scope Process Bypass
      .\windows\instalar.ps1
  Pode rodar de novo com segurança: o que já existe é mantido.
#>
$ErrorActionPreference = 'Stop'
$Raiz = 'C:\ClubGrafCRM'
$Crm = Split-Path -Parent $PSScriptRoot
$Server = Join-Path $Crm 'server'

function Passo($n, $t) { Write-Host "`n[$n] $t" -ForegroundColor Cyan }
function Ok($t) { Write-Host "    OK  $t" -ForegroundColor Green }
function Falha($t) { Write-Host "`nERRO: $t" -ForegroundColor Red; exit 1 }
# Arquivos de configuração precisam ser UTF-8 SEM BOM (o PowerShell 5 coloca BOM com -Encoding UTF8).
function SalvarSemBOM($caminho, $texto) { [IO.File]::WriteAllText($caminho, $texto, (New-Object Text.UTF8Encoding $false)) }
function SenhaAleatoria([int]$bytes = 24) {
  $b = New-Object byte[] $bytes; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  return [Convert]::ToBase64String($b).Replace('+', 'A').Replace('/', 'B').Replace('=', '')
}

# 0. Administrador?
$adm = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $adm) { Falha 'Abra o PowerShell como Administrador (botão direito > Executar como administrador).' }

Passo 1 'Conferindo programas necessários'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { Falha 'Node.js não encontrado. Instale o Node.js 22 LTS (veja o guia) e abra um PowerShell novo.' }
$nodeVer = [int]((node -v).TrimStart('v').Split('.')[0])
if ($nodeVer -lt 22) { Falha "Node.js $nodeVer é antigo. Instale o Node.js 22 LTS." }
Ok "Node.js $(node -v)"
$pgBin = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $pgBin) { Falha 'PostgreSQL não encontrado. Instale o PostgreSQL 17 (veja o guia).' }
$PgBinDir = Split-Path $pgBin.FullName
Ok "PostgreSQL em $PgBinDir"
$caddy = Get-Command caddy -ErrorAction SilentlyContinue
if (-not $caddy -and (Test-Path "$Raiz\caddy\caddy.exe")) { $caddy = Get-Item "$Raiz\caddy\caddy.exe" }
if (-not $caddy) { Falha "Caddy não encontrado. Rode: winget install CaddyServer.Caddy   (ou coloque caddy.exe em $Raiz\caddy\)" }
$CaddyExe = if ($caddy.Source) { $caddy.Source } else { $caddy.FullName }
Ok "Caddy em $CaddyExe"

New-Item -ItemType Directory -Force -Path $Raiz, "$Raiz\backups", "$Raiz\logs", "$Raiz\caddy-data" | Out-Null

Passo 2 'Banco de dados'
$envFile = Join-Path $Server '.env'
if (Test-Path $envFile) {
  Ok 'Configuração (.env) já existe: mantendo senhas e chaves atuais.'
} else {
  $pgPass = Read-Host 'Digite a senha do usuário "postgres" (a que você criou ao instalar o PostgreSQL)' -AsSecureString
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgPass))
  $ownerPass = SenhaAleatoria; $appPass = SenhaAleatoria
  $sql = @"
DO `$`$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'clubgraf_owner') THEN CREATE ROLE clubgraf_owner LOGIN PASSWORD '$ownerPass'; ELSE ALTER ROLE clubgraf_owner PASSWORD '$ownerPass'; END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'clubgraf_app') THEN CREATE ROLE clubgraf_app LOGIN PASSWORD '$appPass'; ELSE ALTER ROLE clubgraf_app PASSWORD '$appPass'; END IF;
END `$`$;
"@
  & $pgBin.FullName -h localhost -U postgres -v ON_ERROR_STOP=1 -c $sql | Out-Null
  if ($LASTEXITCODE -ne 0) { Falha 'Não consegui entrar no PostgreSQL. A senha do postgres está certa?' }
  $existe = & $pgBin.FullName -h localhost -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='clubgraf_crm'"
  if (-not $existe) { & $pgBin.FullName -h localhost -U postgres -c 'CREATE DATABASE clubgraf_crm OWNER clubgraf_owner' | Out-Null }
  & $pgBin.FullName -h localhost -U postgres -d clubgraf_crm -c 'REVOKE ALL ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO clubgraf_owner;' | Out-Null
  # Banco separado só para o teste semanal de restauração (nunca mexe no banco de verdade).
  $existeV = & $pgBin.FullName -h localhost -U postgres -tAc "SELECT 1 FROM pg_database WHERE datname='clubgraf_verificacao'"
  if (-not $existeV) { & $pgBin.FullName -h localhost -U postgres -c 'CREATE DATABASE clubgraf_verificacao OWNER clubgraf_owner' | Out-Null }
  & $pgBin.FullName -h localhost -U postgres -d clubgraf_verificacao -c 'REVOKE ALL ON SCHEMA public FROM PUBLIC; ALTER SCHEMA public OWNER TO clubgraf_owner;' | Out-Null
  Remove-Item Env:\PGPASSWORD
  Ok 'Banco clubgraf_crm e usuários criados.'

  $rng = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($rng); $dataKey = [Convert]::ToBase64String($rng)
  $backupPass = SenhaAleatoria 18
  $copia = Read-Host 'Pasta no HD EXTERNO para a 2ª cópia do backup (ex.: E:\Backup CRM). Enter para pular'
  # Google Drive no modo "Espelhar arquivos": a pasta fica no C: e a tarefa das 22h (conta SYSTEM) consegue gravar. A unidade G: só existe com alguém logado.
  $nuvem = Read-Host 'Pasta do GOOGLE DRIVE (modo Espelhar) para a 3ª cópia (ex.: C:\Users\Edvan\Meu Drive\Backup CRM). Enter para pular'
  if ($nuvem -match '^[Gg]:') { Write-Host '    Aviso: a unidade G: do Google Drive não existe para a tarefa das 22h. Use o modo "Espelhar arquivos" e a pasta no C:.' -ForegroundColor Yellow; $nuvem = Read-Host 'Pasta do Google Drive no C: (Enter para pular)' }
  $conteudo = @"
DATABASE_URL="postgresql://clubgraf_app:$appPass@localhost:5432/clubgraf_crm"
DIRECT_DATABASE_URL="postgresql://clubgraf_owner:$ownerPass@localhost:5432/clubgraf_crm"
DATA_KEY="$dataKey"
BACKUP_PASSWORD="$backupPass"
BACKUP_DIR="$($Raiz -replace '\\','/')/backups"
BACKUP_COPY_DIR="$($copia -replace '\\','/')"
BACKUP_CLOUD_DIR="$($nuvem -replace '\\','/')"
PG_BIN="$($PgBinDir -replace '\\','/')"
PORT=3000
HOST=127.0.0.1
NODE_ENV=production
LOG_DIR="$($Raiz -replace '\\','/')/logs"
"@
  SalvarSemBOM $envFile $conteudo
  # Só administradores e o sistema podem ler o .env
  icacls $envFile /inheritance:r /grant:r '*S-1-5-32-544:F' '*S-1-5-18:F' | Out-Null
  Ok 'Configuração criada com chaves aleatórias.'
  Write-Host "`n    IMPORTANTE: copie o arquivo $envFile para um pendrive e guarde em local seguro." -ForegroundColor Yellow
  Write-Host '    Sem ele (DATA_KEY e BACKUP_PASSWORD) os backups e os CPFs não podem ser abertos.' -ForegroundColor Yellow
  Read-Host '    Pressione Enter depois de copiar'
}

Passo 3 'Instalando e compilando o sistema (pode levar alguns minutos)'
Push-Location $Crm
npm ci --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { Falha 'npm ci falhou.' }
npm run build; if ($LASTEXITCODE -ne 0) { Falha 'Build falhou.' }
npm run db:migrate; if ($LASTEXITCODE -ne 0) { Falha 'Migração do banco falhou.' }
npm run produtos:importar; if ($LASTEXITCODE -ne 0) { Falha 'Importar os produtos falhou.' }
Pop-Location
Ok 'Sistema pronto.'

Passo 4 'Primeiro administrador'
Push-Location $Server; $temAdmin = (npx tsx scripts/create-admin.ts --verificar | Select-Object -Last 1); Pop-Location
if ($temAdmin -eq 'sim') { Ok 'Já existe administrador.' } else {
  $nome = Read-Host 'Seu nome'
  $email = Read-Host 'Seu e-mail (será o login)'
  Push-Location $Server; npm run create-admin -- "$nome" "$email"; Pop-Location
  Read-Host 'Anote a senha provisória acima e pressione Enter'
}

Passo 5 'HTTPS na rede da gráfica (Caddy)'
$nomePc = $env:COMPUTERNAME.ToLower()
$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -in 'Dhcp','Manual' -and $_.IPAddress -notlike '169.*' } | Select-Object -First 1).IPAddress
$caddyfile = @"
{
	storage file_system $($Raiz -replace '\\','/')/caddy-data
	admin off
}

https://$nomePc, https://$ip, https://localhost {
	tls internal
	encode gzip
	reverse_proxy 127.0.0.1:3000
	log {
		output file $($Raiz -replace '\\','/')/logs/acessos.log
	}
}
"@
SalvarSemBOM "$Raiz\Caddyfile" $caddyfile
Ok "Endereços: https://$nomePc e https://$ip"
New-NetFirewallRule -DisplayName 'ClubGraf CRM (HTTPS)' -Direction Inbound -Protocol TCP -LocalPort 443 -Profile Private -Action Allow -ErrorAction SilentlyContinue | Out-Null
Ok 'Firewall: porta 443 liberada só na rede privada.'

Passo 6 'Iniciar junto com o Windows'
$nodeExe = (Get-Command node).Source
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
$sistema = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
$noBoot = New-ScheduledTaskTrigger -AtStartup
Register-ScheduledTask -TaskName 'ClubGraf CRM' -Force -Trigger $noBoot -Principal $sistema -Settings $settings `
  -Action (New-ScheduledTaskAction -Execute $nodeExe -Argument 'dist/index.js' -WorkingDirectory $Server) | Out-Null
Register-ScheduledTask -TaskName 'ClubGraf HTTPS' -Force -Trigger $noBoot -Principal $sistema -Settings $settings `
  -Action (New-ScheduledTaskAction -Execute $CaddyExe -Argument "run --config `"$Raiz\Caddyfile`" --adapter caddyfile") | Out-Null
$npmCmd = (Get-Command npm.cmd).Source
Register-ScheduledTask -TaskName 'ClubGraf Backup' -Force -Trigger (New-ScheduledTaskTrigger -Daily -At 22:00) -Principal $sistema `
  -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun) `
  -Action (New-ScheduledTaskAction -Execute $npmCmd -Argument 'run backup' -WorkingDirectory $Server) | Out-Null
Register-ScheduledTask -TaskName 'ClubGraf Teste do Backup' -Force -Trigger (New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At 23:00) -Principal $sistema `
  -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) `
  -Action (New-ScheduledTaskAction -Execute $npmCmd -Argument 'run backup:verificar' -WorkingDirectory $Server) | Out-Null
# Atalho "Restaurar backup" na pasta C:\ClubGrafCRM (só administradores do Windows conseguem usar).
$restaurar = "@echo off`r`npowershell -NoProfile -ExecutionPolicy Bypass -File `"$PSScriptRoot\restaurar.ps1`"`r`npause`r`n"
SalvarSemBOM "$Raiz\Restaurar backup.cmd" $restaurar
Start-ScheduledTask -TaskName 'ClubGraf CRM'; Start-ScheduledTask -TaskName 'ClubGraf HTTPS'
Ok 'Tarefas criadas: ClubGraf CRM, ClubGraf HTTPS, ClubGraf Backup (todo dia 22h, ou assim que o PC ligar) e ClubGraf Teste do Backup (domingo 23h).'

Passo 7 'Certificado e atalho'
Start-Sleep -Seconds 8
$root = "$Raiz\caddy-data\pki\authorities\local\root.crt"
for ($i = 0; $i -lt 10 -and -not (Test-Path $root); $i++) { Start-Sleep -Seconds 2 }
if (Test-Path $root) {
  Import-Certificate -FilePath $root -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
  Copy-Item $root "$Raiz\certificado-clubgraf.crt" -Force
  Ok "Certificado instalado neste PC. Para os outros PCs use: $Raiz\certificado-clubgraf.crt"
} else { Write-Host '    Aviso: certificado ainda não gerado. Rode o instalador de novo em 1 minuto.' -ForegroundColor Yellow }
& (Join-Path $PSScriptRoot 'criar-atalho.ps1') -Endereco "https://localhost"

Passo 8 'Primeiro backup e teste de restauração'
Push-Location $Server; npm run backup; npm run backup:verificar; Pop-Location

Write-Host "`nPRONTO! Abra o atalho 'CRM ClubGraf' na área de trabalho." -ForegroundColor Green
Write-Host "Nos outros computadores, siga o guia (parte 'Outros computadores') usando o endereço https://$nomePc"
