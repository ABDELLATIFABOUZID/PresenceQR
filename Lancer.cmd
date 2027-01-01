@echo off
cd /d "%~dp0"
set PORT=8091
set HOST=127.0.0.1
where node >nul 2>nul
if errorlevel 1 (
 for /d %%D in ("C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime*") do if exist "%%D\dependencies\node\bin\node.exe" set "PATH=%%D\dependencies\node\bin;%PATH%"
)
node -e "fetch('http://127.0.0.1:8091/').then(r=>r.text()).then(t=>process.exit(t.includes('ENSA Safi')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
 start "" http://127.0.0.1:8091/
 exit /b
)
node server.mjs --demo
pause
