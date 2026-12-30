# Puts an Alverri icon on the desktop that runs start.bat with its window minimised.
$ErrorActionPreference = 'Stop'
$path = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Alverri.lnk'
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
$link.TargetPath = $env:ALV_TARGET
$link.WorkingDirectory = $env:ALV_ROOT
$link.IconLocation = "$env:ALV_ICON,0"
$link.Description = 'Open Alverri'
$link.WindowStyle = 7
$link.Save()
Write-Output $path
