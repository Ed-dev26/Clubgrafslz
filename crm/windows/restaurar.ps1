<#
  Restaurar um backup do CRM ClubGraf (no PC SERVIDOR).
  Use pelo atalho "Restaurar backup" na pasta C:\ClubGrafCRM (botão direito > Executar como administrador).
  ATENÇÃO: troca TODOS os dados atuais pelos do backup. Antes, o sistema guarda um backup de segurança do estado atual.
#>
$ErrorActionPreference = 'Stop'
$Raiz = 'C:\ClubGrafCRM'
$Server = Join-Path (Split-Path -Parent $PSScriptRoot) 'server'
function Falha($t) { Write-Host "`nERRO: $t" -ForegroundColor Red; exit 1 }

$adm = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $adm) { Falha 'Clique com o botão direito em "Restaurar backup" e escolha "Executar como administrador".' }

Write-Host "`nRESTAURAR BACKUP DO CRM CLUBGRAF" -ForegroundColor Cyan
Write-Host 'Isto troca TODOS os dados atuais pelos do backup escolhido.' -ForegroundColor Yellow
Write-Host 'Só faça se perdeu dados (PC queimou, banco estragou). Na dúvida, chame o suporte.' -ForegroundColor Yellow

$lista = @(Get-ChildItem "$Raiz\backups\*.cgbk" -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 15)
Write-Host "`nBackups neste PC (o mais novo primeiro):"
for ($i = 0; $i -lt $lista.Count; $i++) { Write-Host ("  {0,2}) {1}   ({2:N1} MB)" -f ($i + 1), $lista[$i].Name, ($lista[$i].Length / 1MB)) }
Write-Host '   O) Outro arquivo (HD externo, Google Drive, pendrive)'
$escolha = Read-Host "`nDigite o número do backup (ou O)"
if ($escolha -match '^[Oo]$') {
  $arquivo = Read-Host 'Caminho completo do arquivo .cgbk (ex.: E:\Backup CRM\crm_2026-11-29_220000.cgbk)'
} elseif ($escolha -match '^\d+$' -and [int]$escolha -ge 1 -and [int]$escolha -le $lista.Count) {
  $arquivo = $lista[[int]$escolha - 1].FullName
} else { Falha 'Escolha inválida. Nada foi alterado.' }
if (-not (Test-Path $arquivo)) { Falha "Arquivo não encontrado: $arquivo" }

$senha = Read-Host 'Se este backup veio de OUTRO PC, digite a senha do backup (BACKUP_PASSWORD do .env guardado no pendrive). Senão, só Enter' -AsSecureString
$senhaTexto = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($senha))

$ok = Read-Host "`nPara confirmar, digite RESTAURAR"
if ($ok -cne 'RESTAURAR') { Falha 'Cancelado. Nada foi alterado.' }

Write-Host "`nParando o CRM..." -ForegroundColor Cyan
Stop-ScheduledTask -TaskName 'ClubGraf CRM' -ErrorAction SilentlyContinue
Start-Sleep -Seconds 3
try {
  if ($senhaTexto) { $env:CRM_BACKUP_PASSWORD = $senhaTexto }
  Push-Location $Server
  cmd /c "npm run restore -- `"$arquivo`" --confirmar"
  $codigo = $LASTEXITCODE
  Pop-Location
} finally {
  Remove-Item Env:\CRM_BACKUP_PASSWORD -ErrorAction SilentlyContinue
  Write-Host 'Ligando o CRM de novo...' -ForegroundColor Cyan
  Start-ScheduledTask -TaskName 'ClubGraf CRM' -ErrorAction SilentlyContinue
}
if ($codigo -ne 0) { Falha 'A restauração não terminou. Veja a mensagem acima e chame o suporte.' }
Write-Host "`nPRONTO! Abra o CRM de novo em todos os computadores." -ForegroundColor Green
