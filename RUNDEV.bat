@echo off
title AMBULATORIO DIGITAL - Servidor de Desenvolvimento
cd /d "%~dp0"

echo ============================================================
echo   AMBULATORIO DIGITAL - Servidor de Desenvolvimento
echo ============================================================
echo.

where npm >nul 2>nul
if errorlevel 1 (
  echo [ERRO] Node.js/npm nao encontrado. Instale em https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\.bin\next.cmd" (
  echo Instalando dependencias, aguarde...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo [ERRO] Falha ao instalar as dependencias.
    pause
    exit /b 1
  )
  echo.
)

rem ---- Procura a primeira porta livre a partir da 3000 ----
set PORT=3000

:checkport
netstat -ano | findstr /R /C:":%PORT% .*LISTENING" >nul
if not errorlevel 1 (
  echo Porta %PORT% em uso, tentando a proxima...
  set /a PORT+=1
  goto checkport
)

echo.
echo Porta livre encontrada: %PORT%
echo.
echo   Sistema: http://localhost:%PORT%
echo   Painel:  http://localhost:%PORT%/painel
echo.
echo Para parar o servidor, pressione Ctrl+C nesta janela.
echo ============================================================
echo.

rem Abre o navegador alguns segundos depois, quando o servidor ja subiu
start "" /min cmd /c "timeout /t 10 /nobreak >nul & start http://localhost:%PORT%"

call npx next dev -p %PORT%

pause
