<#
  Atualiza o CRM com segurança. Rode no PC servidor, como Administrador, dentro da pasta crm.
  1) faz backup  2) baixa a versão nova  3) instala, compila e migra  4) se algo falhar, volta tudo sozinho.
#>
$ErrorActionPreference = 'Stop'
$Crm = Split-Path -Parent $PSScriptRoot
$Server = Join-Path $Crm 'server'
Set-Location $Crm

function Rodar($cmd) { Write-Host "> $cmd" -ForegroundColor DarkGray; cmd /c $cmd; if ($LASTEXITCODE -ne 0) { throw "Falhou: $cmd" } }

$anterior = (git rev-parse HEAD).Trim()
Write-Host "Versão atual: $anterior"
Write-Host '[1/4] Backup antes de atualizar...' -ForegroundColor Cyan
Push-Location $Server; Rodar 'npm run backup -- antes-de-atualizar'; Pop-Location
$backup = Get-ChildItem 'C:\ClubGrafCRM\backups\*antes-de-atualizar*.cgbk' | Sort-Object LastWriteTime -Descending | Select-Object -First 1

Write-Host '[2/4] Baixando a versão nova...' -ForegroundColor Cyan
Rodar 'git fetch origin main'
Rodar 'git checkout --detach origin/main'

$migrou = $false
try {
  Write-Host '[3/4] Instalando e compilando...' -ForegroundColor Cyan
  Stop-ScheduledTask -TaskName 'ClubGraf CRM' -ErrorAction SilentlyContinue
  Rodar 'npm ci --no-audit --no-fund'
  Rodar 'npm run build'
  $migrou = $true
  Rodar 'npm run db:migrate'
  Rodar 'npm run produtos:importar'
  Start-ScheduledTask -TaskName 'ClubGraf CRM'
  Start-Sleep -Seconds 6
  $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 10
  if ($r.StatusCode -ne 200) { throw 'O CRM não respondeu depois de atualizar.' }
  Write-Host '[4/4] Atualizado com sucesso!' -ForegroundColor Green
} catch {
  Write-Host "`nA atualização falhou: $_" -ForegroundColor Red
  Write-Host 'Voltando para a versão anterior...' -ForegroundColor Yellow
  Stop-ScheduledTask -TaskName 'ClubGraf CRM' -ErrorAction SilentlyContinue
  git checkout --detach $anterior
  cmd /c 'npm ci --no-audit --no-fund'; cmd /c 'npm run build'
  if ($migrou -and $backup) {
    Push-Location $Server; cmd /c "npm run restore -- `"$($backup.FullName)`" --confirmar"; Pop-Location
  }
  Start-ScheduledTask -TaskName 'ClubGraf CRM'
  Write-Host 'Voltamos para a versão anterior. Nada foi perdido. Envie esta tela ao suporte.' -ForegroundColor Yellow
  exit 1
}
