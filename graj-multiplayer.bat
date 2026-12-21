@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Przyplyw Mgly - multiplayer
where node >nul 2>nul
if errorlevel 1 goto node_missing
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 goto node_missing
set "NODE_OPTIONS=%NODE_OPTIONS% --use-system-ca"
if not exist "node_modules\.bin\tsx.cmd" (
  echo Pierwsze uruchomienie: pobieram zaleznosci gry...
  call npm.cmd ci
  if errorlevel 1 goto failed
)
if /i "%~1"=="--stop" (
  set "STOP_ONLY=1"
  call npm.cmd run multiplayer
  if errorlevel 1 goto failed
  exit /b 0
)
if not exist server.env (
  echo Pierwsze uruchomienie: przygotowuje Quick Tunnel...
  call npm.cmd run internet:setup
  if errorlevel 1 goto failed
)
echo Przygotowuje aktualna wersje gry...
call npm.cmd run build
if errorlevel 1 goto failed
if /i "%~1"=="--check" (
  set "CHECK_ONLY=1"
) else (
  set "OPEN_BROWSER=1"
)
echo.
echo Okno serwera zostaw otwarte podczas gry. Ctrl+C zapisuje sesje i zamyka serwer.
call npm.cmd run multiplayer
if errorlevel 1 goto failed
exit /b 0
:node_missing
echo Zainstaluj Node.js 24 lub nowszy z oficjalnej strony nodejs.org, potem uruchom ten plik ponownie.
pause
exit /b 1
:failed
echo.
echo Uruchomienie nie powiodlo sie. Sprawdz komunikat powyzej.
echo Jezeli port jest zajety, zamknij poprzedni serwer albo ustaw inne LOCAL_PORT i TUNNEL_PORT w server.env.
pause
exit /b 1
