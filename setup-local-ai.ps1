$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$localRoot = Join-Path $PSScriptRoot '.local'
$venvPython = Join-Path $localRoot 'venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $venvPython)) {
    python -m venv (Join-Path $localRoot 'venv')
    if ($LASTEXITCODE -ne 0) { throw 'Python 3.10-3.13 is required.' }
}
Write-Host 'Installing local AI dependencies. Several GB of free disk space and internet are required.'
& $venvPython -m pip install --no-cache-dir torch==2.7.1 --index-url https://download.pytorch.org/whl/cu126
if ($LASTEXITCODE -ne 0) { throw 'PyTorch installation failed. Run setup again after checking your connection.' }
& $venvPython -m pip install --no-cache-dir -r local_ai/requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'AI dependency installation failed.' }
& $venvPython local_ai/check_runtime.py
if ($LASTEXITCODE -ne 0) { throw 'Local AI runtime could not be loaded.' }
& $venvPython local_ai/prepare.py
if ($LASTEXITCODE -ne 0) { throw 'Model download failed. Run setup again to resume.' }
Write-Host 'Local AI is ready. Start CharacterForge with npm start. No API key is needed.'
