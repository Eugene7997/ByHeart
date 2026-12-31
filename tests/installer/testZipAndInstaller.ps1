$share = "\\host.lan\Data"
$testDir = "C:\byheart-test"
$installedExe = "$env:LOCALAPPDATA\Programs\byheart\ByHeart.exe"
$script:failures = 0

function Write-Check($Name, $Passed) {
  if (-not $Passed) { $script:failures++ }
  "$(if ($Passed) { 'PASS' } else { 'FAIL' }) $Name"
}

function Remove-AppData {
  Remove-Item "$env:APPDATA\byheart" -Recurse -Force -ErrorAction SilentlyContinue
}

function Uninstall-ByHeart {
  $uninstaller = Get-ChildItem (Split-Path $installedExe) -Filter "Uninstall*.exe" -ErrorAction SilentlyContinue
  if (-not $uninstaller) { return }
  Start-Process $uninstaller.FullName /S -Wait
  # The uninstaller continues in a second process, which -Wait does not see.
  for ($i = 0; $i -lt 30 -and (Test-Path $installedExe); $i++) { Start-Sleep 1 }
}

function Test-ByHeart($Exe, $Label) {
  Remove-AppData
  & "$testDir\node.exe" "$testDir\readScriptAloud.mjs" $Exe $Label "$testDir\screenshots" 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { $script:failures++ }
}

Uninstall-ByHeart
Remove-Item $testDir -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory "$testDir\screenshots" | Out-Null
Copy-Item "$share\*" $testDir -Exclude results

$runtimeDlls = "msvcp140", "vcruntime140", "vcruntime140_1", "vcomp140"
$alreadyInWindows = $runtimeDlls | Where-Object { Test-Path "$env:windir\System32\$_.dll" }
Write-Check "Windows does not have the Visual C++ runtime $alreadyInWindows" (-not $alreadyInWindows)

"`n--- Zip"
Expand-Archive "$testDir\app.zip" "$testDir\zip"
Test-ByHeart "$testDir\zip\ByHeart.exe" "zip"

"`n--- Installer"
$setup = Start-Process "$testDir\setup.exe" /S -Wait -PassThru
Write-Check "installs" ($setup.ExitCode -eq 0 -and (Test-Path $installedExe))
Test-ByHeart $installedExe "installed"
Uninstall-ByHeart
Write-Check "uninstalls" (-not (Test-Path $installedExe))

Copy-Item "$testDir\screenshots\*" "$share\results"
"`n$(if ($script:failures) { 'Some checks failed.' } else { 'All checks passed.' })"
exit [int]($script:failures -gt 0)
