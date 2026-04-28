@echo off
chcp 65001 >nul
title TamTamMarket - Setup Windows

echo.
echo ============================================================
echo   TamTamMarket - Setup automat Windows
echo ============================================================
echo.

:: ── Verificare Node.js ─────────────────────────────────────────
echo [1/6] Verificare Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo  EROARE: Node.js nu este instalat!
    echo  Descarca de la: https://nodejs.org/en/download
    echo  Instaleaza versiunea LTS si relanseaza acest script.
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do echo  OK: Node.js %%i

:: ── Verificare pnpm ────────────────────────────────────────────
echo [2/6] Verificare pnpm...
pnpm --version >nul 2>&1
if errorlevel 1 (
    echo  pnpm nu este instalat. Se instaleaza...
    npm install -g pnpm@9
    if errorlevel 1 (
        echo  EROARE: Nu s-a putut instala pnpm.
        pause
        exit /b 1
    )
)
for /f "tokens=*" %%i in ('pnpm --version') do echo  OK: pnpm %%i

:: ── Verificare PostgreSQL ──────────────────────────────────────
echo [3/6] Verificare PostgreSQL...
psql --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  ATENTIE: psql nu este in PATH.
    echo  Adauga manual: C:\Program Files\PostgreSQL\16\bin la PATH
    echo  sau verifica instalarea PostgreSQL.
    echo.
    echo  Apasa orice tasta pentru a continua oricum...
    pause >nul
) else (
    for /f "tokens=*" %%i in ('psql --version') do echo  OK: %%i
)

:: ── Creare baza de date ────────────────────────────────────────
echo [4/6] Configurare baza de date PostgreSQL...
echo.
echo  Se va crea baza de date 'tamtammarket' si utilizatorul 'tamtam'.
echo  Va fi nevoie de parola utilizatorului 'postgres' (superuser PostgreSQL).
echo.

psql -U postgres -c "CREATE DATABASE tamtammarket;" 2>nul
psql -U postgres -c "CREATE USER tamtam WITH PASSWORD 'tamtam123';" 2>nul
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE tamtammarket TO tamtam;" 2>nul
psql -U postgres -d tamtammarket -c "GRANT ALL ON SCHEMA public TO tamtam;" 2>nul

echo  OK: Baza de date configurata.

:: ── Creare fisier .env ─────────────────────────────────────────
echo [5/6] Creare fisier configurare (.env)...
if not exist "apps\api\.env" (
    (
        echo DATABASE_URL=postgresql://tamtam:tamtam123@localhost:5432/tamtammarket
        echo API_PORT=3001
        echo API_HOST=0.0.0.0
        echo JWT_SECRET=tamtam-jwt-secret-schimba-in-productie-32chars
        echo JWT_REFRESH_SECRET=tamtam-refresh-secret-schimba-32chars
        echo JWT_EXPIRES_IN=15m
        echo JWT_REFRESH_EXPIRES_IN=7d
        echo NODE_ENV=development
        echo CORS_ORIGIN=http://localhost:5173
        echo LOG_LEVEL=warn
    ) > apps\api\.env
    echo  OK: Fisier apps\api\.env creat.
) else (
    echo  OK: Fisier .env deja exista, se pastreaza.
)

:: ── Instalare dependente ───────────────────────────────────────
echo [6/6] Instalare dependente (poate dura 1-3 minute)...
pnpm install
if errorlevel 1 (
    echo  EROARE: Instalare esuat.
    pause
    exit /b 1
)
echo  OK: Dependente instalate.

:: ── Migratie + Seed ───────────────────────────────────────────
echo.
echo [Bonus] Rulare migratii baza de date...
pnpm db:migrate
if errorlevel 1 (
    echo  EROARE la migratii. Verifica conexiunea la PostgreSQL.
    echo  Verifica parola in apps\api\.env la DATABASE_URL.
    pause
    exit /b 1
)

echo.
echo [Bonus] Populare cu date demo...
pnpm db:seed

:: ── Succes ─────────────────────────────────────────────────────
echo.
echo ============================================================
echo   Setup complet!
echo ============================================================
echo.
echo   Porneste aplicatia cu: start-windows.bat
echo.
echo   sau manual:
echo     - Fereastra 1: cd apps\api  ^&^& npx tsx src\index.ts
echo     - Fereastra 2: cd apps\web  ^&^& npx vite
echo.
echo   Acces: http://localhost:5173
echo   Login: admin@demo.tamtammarket.ro / admin123
echo.
pause
