<#
  Rode nos OUTROS computadores (balcão, financeiro...), como Administrador.
  Antes, copie o arquivo C:\ClubGrafCRM\certificado-clubgraf.crt do PC servidor para a mesma pasta deste script.
  Uso: .\configurar-outro-pc.ps1 -Servidor nome-do-pc-servidor
#>
param([Parameter(Mandatory = $true)][string]$Servidor)
$ErrorActionPreference = 'Stop'
$crt = Join-Path $PSScriptRoot 'certificado-clubgraf.crt'
if (-not (Test-Path $crt)) { Write-Host "Copie certificado-clubgraf.crt do servidor para $PSScriptRoot" -ForegroundColor Red; exit 1 }
Import-Certificate -FilePath $crt -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
Write-Host '    OK  Certificado instalado' -ForegroundColor Green
if (-not (Test-NetConnection $Servidor -Port 443 -InformationLevel Quiet)) {
  Write-Host "    Aviso: não consegui falar com $Servidor na porta 443. O servidor está ligado e na mesma rede?" -ForegroundColor Yellow
}
& (Join-Path $PSScriptRoot 'criar-atalho.ps1') -Endereco "https://$Servidor"
