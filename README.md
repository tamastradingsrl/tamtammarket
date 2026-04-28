# TamTamMarket — POS & Business Management SaaS

Sistem complet de gestiune pentru retail românesc: casă de marcat, inventar, CRM clienți, comenzi aprovizionare, promoții, cheltuieli și rapoarte de profit.

---

## Cuprins

- [Cerințe sistem](#cerinte-sistem)
- [Instalare rapidă Windows](#instalare-rapida-windows)
- [Instalare manuală pas cu pas](#instalare-manuala)
- [Structura proiectului](#structura-proiectului)
- [Module disponibile](#module-disponibile)
- [Comenzi utile](#comenzi-utile)
- [Date demo](#date-demo)
- [Troubleshooting](#troubleshooting)

---

## Cerinte Sistem

| Cerință | Versiune minimă | Link descărcare |
|---|---|---|
| **Node.js** | 20.x LTS | https://nodejs.org/en/download |
| **pnpm** | 9.x | `npm install -g pnpm` |
| **PostgreSQL** | 14+ | https://www.postgresql.org/download/windows/ |
| **Git** | orice | https://git-scm.com/download/win |

> **Windows:** Toate comenzile de mai jos se rulează în **Command Prompt** sau **PowerShell** ca Administrator.

---

## Instalare Rapida Windows

### Pasul 1 — Descarcă proiectul

```cmd
git clone https://github.com/tamastradingsrl/tamtammarket.git
cd tamtammarket
git checkout claude/inventory-sales-system-Ual57
```

### Pasul 2 — Rulează scriptul de setup automat

```cmd
setup-windows.bat
```

Scriptul face automat: instalare dependențe, creare bază de date, migrații și seed date demo.

### Pasul 3 — Pornește aplicația

```cmd
start-windows.bat
```

Deschide browserul la **http://localhost:5173**

**Login:** `admin@demo.tamtammarket.ro` / `admin123`

---

## Instalare Manuala

### 1. Clonează repository-ul

```cmd
git clone https://github.com/tamastradingsrl/tamtammarket.git
cd tamtammarket
git checkout claude/inventory-sales-system-Ual57
```

### 2. Instalează Node.js și pnpm

Descarcă Node.js 20 LTS de la https://nodejs.org/en/download și instalează-l.

Apoi instalează pnpm:
```cmd
npm install -g pnpm@9
```

Verifică instalarea:
```cmd
node --version
pnpm --version
```

### 3. Instalează PostgreSQL

Descarcă PostgreSQL de la https://www.postgresql.org/download/windows/

La instalare reține:
- **Port:** 5432 (default)
- **Parolă superuser (postgres):** alege o parolă și noteaz-o

### 4. Creează baza de date

Deschide **pgAdmin** (instalat cu PostgreSQL) sau rulează în Command Prompt:

```cmd
psql -U postgres -c "CREATE DATABASE tamtammarket;"
psql -U postgres -c "CREATE USER tamtam WITH PASSWORD 'tamtam123';"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE tamtammarket TO tamtam;"
psql -U postgres -d tamtammarket -c "GRANT ALL ON SCHEMA public TO tamtam;"
```

> Dacă `psql` nu e recunoscut, adaugă PostgreSQL la PATH:
> `C:\Program Files\PostgreSQL\16\bin` (adaptează versiunea)

### 5. Configurează variabilele de mediu

Copiază fișierul exemplu și editează-l:

```cmd
copy .env.example apps\api\.env
```

Deschide `apps\api\.env` cu Notepad și modifică:

```env
DATABASE_URL=postgresql://tamtam:tamtam123@localhost:5432/tamtammarket
API_PORT=3001
API_HOST=0.0.0.0
JWT_SECRET=schimba-asta-cu-minim-32-caractere-random
JWT_REFRESH_SECRET=alt-secret-minim-32-caractere-random
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
LOG_LEVEL=warn
```

> **Important:** Dacă ai setat altă parolă la PostgreSQL, modifică `tamtam123` în `DATABASE_URL`.

### 6. Instalează dependențele

```cmd
pnpm install
```

### 7. Rulează migrațiile bazei de date

```cmd
pnpm db:migrate
```

Ar trebui să vezi:
```
✓ 001_initial_schema.sql applied
✓ 002_business_modules.sql applied
Migrations complete.
```

### 8. Populează cu date demo

```cmd
pnpm db:seed
```

Ar trebui să vezi:
```
✓ Tenant: ...
✓ Store: ...
✓ Terminal: ...
✓ 8 produse adaugate
Seed complete! Login: admin@demo.tamtammarket.ro / admin123
```

### 9. Pornește aplicația

Deschide **două ferestre** Command Prompt, ambele în folderul `tamtammarket`:

**Fereastra 1 — Backend API:**
```cmd
cd apps\api
npx tsx src\index.ts
```

**Fereastra 2 — Frontend Web:**
```cmd
cd apps\web
npx vite
```

Sau, dintr-o singură fereastră cu Turbo:
```cmd
pnpm dev
```

### 10. Accesează aplicația

Deschide browserul la: **http://localhost:5173**

---

## Structura Proiectului

```
tamtammarket/
│
├── apps/
│   ├── api/                    # Backend Fastify (Node.js + PostgreSQL)
│   │   ├── src/
│   │   │   ├── db/
│   │   │   │   ├── client.ts           # Conexiune PostgreSQL
│   │   │   │   ├── migrate.ts          # Runner migrații SQL
│   │   │   │   ├── seed.ts             # Date demo
│   │   │   │   └── migrations/
│   │   │   │       ├── 001_initial_schema.sql   # Schema de bază
│   │   │   │       └── 002_business_modules.sql # Module business
│   │   │   ├── routes/
│   │   │   │   ├── auth.ts             # Autentificare JWT + PIN
│   │   │   │   ├── products.ts         # Produse + categorii
│   │   │   │   ├── inventory.ts        # Stoc + mișcări
│   │   │   │   ├── sales.ts            # Bonuri fiscale + ture
│   │   │   │   ├── reports.ts          # Rapoarte + profit + angajați
│   │   │   │   ├── customers.ts        # CRM clienți + fidelitate
│   │   │   │   ├── procurement.ts      # Furnizori + comenzi achiziție
│   │   │   │   ├── promotions.ts       # Motor promoții
│   │   │   │   ├── expenses.ts         # Cheltuieli operaționale
│   │   │   │   ├── stores.ts           # Magazine + terminale
│   │   │   │   └── tenants.ts          # Multi-tenant SaaS
│   │   │   ├── index.ts                # Entry point API
│   │   │   └── server.ts               # Configurare Fastify
│   │   └── package.json
│   │
│   ├── web/                    # Frontend React (Vite + TailwindCSS)
│   │   ├── src/
│   │   │   ├── pages/
│   │   │   │   ├── auth/               # Login
│   │   │   │   ├── dashboard/          # Dashboard + Layout
│   │   │   │   ├── pos/                # Casă de marcat POS
│   │   │   │   ├── products/           # Catalog produse
│   │   │   │   ├── inventory/          # Gestiune stoc
│   │   │   │   ├── reports/            # Rapoarte business
│   │   │   │   ├── customers/          # CRM clienți
│   │   │   │   ├── procurement/        # Achiziții furnizori
│   │   │   │   ├── promotions/         # Promoții și reduceri
│   │   │   │   ├── expenses/           # Cheltuieli
│   │   │   │   └── settings/           # Setări
│   │   │   ├── store/
│   │   │   │   ├── auth.ts             # Zustand: autentificare
│   │   │   │   └── cart.ts             # Zustand: coș POS
│   │   │   ├── lib/
│   │   │   │   ├── api.ts              # Axios + interceptori JWT
│   │   │   │   └── utils.ts            # Formatare RON, date
│   │   │   ├── App.tsx                 # Routing principal
│   │   │   └── main.tsx                # Entry point React
│   │   └── package.json
│   │
│   └── bridge/                 # Electron desktop (POS offline)
│
├── packages/
│   ├── shared/                 # Tipuri TypeScript comune
│   └── printer/                # Driver imprimantă fiscală Datecs
│
├── .env.example                # Template variabile mediu
├── setup-windows.bat           # Setup automat Windows
├── start-windows.bat           # Pornire rapidă Windows
├── package.json                # Root workspace (Turbo)
└── pnpm-workspace.yaml
```

---

## Module Disponibile

### Casa de Marcat POS (`/pos`)
- Scanare cod bare (USB/webcam)
- Grid produse cu filtrare categorii
- Coș cu discounturi per articol
- Plată numerar / card / voucher
- Gestionare ture (shift-uri)
- Integrare imprimantă fiscală Datecs

### Dashboard (`/`)
- KPI: vânzări azi, profit brut lunar, clienți noi
- Grafic vânzări pe ore (azi)
- Grafic Venituri vs Profit (luna curentă)
- Top produse vândute
- Alerte stoc scăzut
- Comenzi aprovizionare în așteptare

### Rapoarte Business (`/reports`)
- **Vânzări** — evoluție zilnică/săptămânală/lunară
- **Profit & Loss** — venituri, COGS, cheltuieli, marjă per produs
- **Angajați** — bon mediu, ture lucrate, clienți unici per casier
- **Clienți CRM** — LTV, clienți la risc, rată identificare
- **TVA** — declarație defalcată pe cote (19%, 9%, 5%, 0%)

### Clienți CRM (`/customers`)
- Bază de date clienți cu contact
- Puncte de fidelitate cu istoric
- Valoare totală cheltuită (LTV)
- Ultimele cumpărături

### Achiziții & Furnizori (`/procurement`)
- Gestionare furnizori (CUI, contact)
- Comenzi de achiziție (draft → trimis → recepționat)
- Recepție parțială sau totală
- Update automat stoc la recepție

### Promoții & Reduceri (`/promotions`)
- Reducere procentuală (ex: -15%)
- Reducere fixă cu cod cupon (ex: VIP50)
- Cumperi X iei Y gratuit (BxGy)
- Limitare perioadă și număr utilizări

### Cheltuieli (`/expenses`)
- Înregistrare cheltuieli pe categorii
- Sumar grafic pie pe categorii
- Trend lunar cheltuieli
- TVA deductibil separat

### Inventar (`/inventory`)
- Niveluri stoc per magazin
- Ajustări manuale cu audit trail
- Mișcări stoc (recepție, vânzare, transfer, inventariere)
- Alerte stoc minim

---

## Comenzi Utile

```cmd
# Instalare dependențe
pnpm install

# Rulare migrații DB
pnpm db:migrate

# Populare date demo
pnpm db:seed

# Pornire în development (API + Web simultan)
pnpm dev

# Build pentru producție
pnpm build

# Verificare tipuri TypeScript
pnpm typecheck

# Linting cod
pnpm lint
```

---

## Date Demo

După `pnpm db:seed` vei avea:

| Entitate | Date create |
|---|---|
| **Utilizator admin** | admin@demo.tamtammarket.ro / admin123 |
| **Magazin** | Supermarket Central, București |
| **Terminal POS** | Casa 1 |
| **Produse** | 8 produse (pâine, lapte, apă, salam, etc.) |
| **Categorii** | 7 categorii (Alimentare, Băuturi, Lactate, etc.) |
| **Rate TVA** | 19%, 9%, 5%, 0% |
| **Clienți** | 5 clienți demo cu puncte fidelitate |
| **Furnizori** | Metro, Profi Distribution, Selgros |
| **Categorii cheltuieli** | Chirie, Salarii, Transport, Marketing, IT, Diverse |
| **Cheltuieli** | 11 cheltuieli pe 2 luni |
| **Promoții** | Reducere vară -15%, Cod VIP50 (-50 RON) |

---

## Troubleshooting

### Eroare: `psql` nu este recunoscut

Adaugă PostgreSQL la variabilele de sistem PATH:
1. Caută "Variabile de mediu sistem" în Start
2. Click pe "Variabile de mediu"
3. La "Path" → Edit → New → adaugă: `C:\Program Files\PostgreSQL\16\bin`
4. Repornește Command Prompt

### Eroare: `pnpm` nu este recunoscut

```cmd
npm install -g pnpm@9
```

Dacă tot nu merge, repornește Command Prompt după instalare.

### Eroare: `Cannot connect to database`

Verifică că PostgreSQL rulează:
- Deschide **Task Manager** → Services → caută `postgresql`
- Sau: Start → "Services" → caută PostgreSQL → Start

Verifică credențialele din `apps\api\.env`:
```
DATABASE_URL=postgresql://tamtam:tamtam123@localhost:5432/tamtammarket
```

### Eroare: Port 3001 sau 5173 deja folosit

```cmd
# Găsește procesul care folosește portul 3001
netstat -ano | findstr :3001
# Oprește procesul (înlocuiește PID cu numărul găsit)
taskkill /PID <PID> /F
```

### Eroare la migrații: permisiuni

```cmd
psql -U postgres -d tamtammarket -c "GRANT ALL ON SCHEMA public TO tamtam;"
psql -U postgres -d tamtammarket -c "GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO tamtam;"
```

### Frontend se încarcă dar nu se conectează la API

Verifică că serverul API rulează (fereastra 1) și că în `apps\web\vite.config.ts` proxy-ul pointează la `http://localhost:3001`.

---

## Stack Tehnologic

| Layer | Tehnologie |
|---|---|
| **Backend** | Fastify 5, Node.js 20, PostgreSQL 16 |
| **Frontend** | React 18, React Router 6, TanStack Query, Zustand |
| **Styling** | Tailwind CSS 3, Lucide Icons |
| **Grafice** | Recharts |
| **Desktop** | Electron 33 (opțional, pentru POS offline) |
| **Build** | Turbo 2, Vite 6, TypeScript 5.7 |
| **Auth** | JWT (access 15min + refresh 7 zile) |
| **Validare** | Zod |

---

## Licență

Proprietar — TamasTradingSRL. Toate drepturile rezervate.
