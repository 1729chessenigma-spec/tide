# Installs Tide on Windows. Run it with the command on the Tide download page.
# Files fetched by PowerShell are not marked "downloaded from the internet", so Windows doesn't show the
# "Windows protected your PC" screen. Read this script before you run it; it only does what the comments say.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$url = $env:TIDE_URL
if (-not $url) { Write-Host 'No download address was given. Copy the whole command from the Tide download page.'; return }
$dest = Join-Path $env:LOCALAPPDATA 'Tide'
$zip = Join-Path $env:TEMP 'Tide-Windows.zip'
$work = Join-Path $env:TEMP 'tide-install'
Write-Host 'Downloading Tide (about 150 MB)...'
Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
# Close a running Tide, then replace it.
Get-Process -Name Tide -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep -Seconds 1
if (Test-Path $work) { Remove-Item $work -Recurse -Force }
Expand-Archive -Path $zip -DestinationPath $work -Force
if (-not (Test-Path (Join-Path $work 'Tide\Tide.exe'))) { Write-Host 'The download was not what was expected.'; return }
if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
Move-Item -Path (Join-Path $work 'Tide') -Destination $dest
Get-ChildItem $dest -Recurse -File | Unblock-File
Remove-Item $zip, $work -Recurse -Force -ErrorAction SilentlyContinue
# A Start menu entry, so Tide can be opened (and pinned) like any app.
$lnk = Join-Path ([Environment]::GetFolderPath('Programs')) 'Tide.lnk'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
$s.TargetPath = Join-Path $dest 'Tide.exe'; $s.WorkingDirectory = $dest; $s.Save()
Write-Host "Installed in $dest. Opening Tide..."
Start-Process (Join-Path $dest 'Tide.exe')
