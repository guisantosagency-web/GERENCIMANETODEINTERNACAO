@echo off
title Painel de Chamada - HTO Caxias

rem ============================================================
rem  Abre o Painel de Chamada em TELA CHEIA, com SOM liberado,
rem  sem precisar clicar em nada (modo quiosque do Chrome/Edge).
rem
rem  Para fechar o painel: pressione Alt+F4.
rem
rem  Se o sistema estiver publicado na internet, troque o endereco
rem  abaixo pelo endereco do sistema + /painel
rem ============================================================
set "PAINEL_URL=http://localhost:3000/painel"

set "NAVEGADOR="
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "NAVEGADOR=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not defined NAVEGADOR if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" set "NAVEGADOR=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not defined NAVEGADOR if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "NAVEGADOR=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not defined NAVEGADOR if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" set "NAVEGADOR=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not defined NAVEGADOR if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" set "NAVEGADOR=%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"

if not defined NAVEGADOR (
  echo [ERRO] Google Chrome ou Microsoft Edge nao encontrado.
  pause
  exit /b 1
)

echo Abrindo o painel em %PAINEL_URL% ...

rem Perfil separado: garante o modo quiosque mesmo com o navegador ja aberto
start "" "%NAVEGADOR%" --kiosk "%PAINEL_URL%" --autoplay-policy=no-user-gesture-required --user-data-dir="%LocalAppData%\PainelChamadaHTO" --no-first-run --disable-session-crashed-bubble --disable-infobars --overscroll-history-navigation=0

exit /b 0
