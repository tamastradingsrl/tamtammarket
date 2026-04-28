@echo off
chcp 65001 >nul
title TamTamMarket - Pornire Aplicatie

echo.
echo ============================================================
echo   TamTamMarket - Pornire Aplicatie
echo ============================================================
echo.

:: Verificare .env
if not exist "apps\api\.env" (
    echo  EROARE: Fisierul apps\api\.env nu exista.
    echo  Ruleaza mai intai: setup-windows.bat
    pause
    exit /b 1
)

:: Pornire API in fereastra noua
echo  Se porneste Backend API (port 3001)...
start "TamTamMarket API" cmd /k "cd apps\api && npx tsx src\index.ts"

:: Asteapta 3 secunde ca API-ul sa porneasca
timeout /t 3 /nobreak >nul

:: Pornire Frontend in fereastra noua
echo  Se porneste Frontend Web (port 5173)...
start "TamTamMarket Web" cmd /k "cd apps\web && npx vite --host"

:: Asteapta 4 secunde ca Vite sa porneasca
timeout /t 4 /nobreak >nul

:: Deschide browserul
echo  Se deschide browserul...
start "" "http://localhost:5173"

echo.
echo ============================================================
echo   Aplicatia ruleaza!
echo ============================================================
echo.
echo   Frontend:  http://localhost:5173
echo   Backend:   http://localhost:3001
echo   API Health: http://localhost:3001/health
echo.
echo   Login: admin@demo.tamtammarket.ro
echo   Parola: admin123
echo.
echo   Pentru a opri: inchide ferestrele "TamTamMarket API" si
echo   "TamTamMarket Web" sau apasa Ctrl+C in ele.
echo.
pause
