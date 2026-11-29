<#  Cria o atalho "CRM ClubGraf" na área de trabalho, abrindo em janela própria (Microsoft Edge modo app). #>
param([Parameter(Mandatory = $true)][string]$Endereco)
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Host 'Microsoft Edge não encontrado.' -ForegroundColor Red; exit 1 }
$desktop = [Environment]::GetFolderPath('CommonDesktopDirectory')
$s = (New-Object -ComObject WScript.Shell).CreateShortcut("$desktop\CRM ClubGraf.lnk")
$s.TargetPath = $edge
$s.Arguments = "--app=$Endereco --window-size=1440,900"
$s.Description = 'CRM ClubGraf'
$s.Save()
Write-Host "    OK  Atalho criado na área de trabalho ($Endereco)" -ForegroundColor Green
