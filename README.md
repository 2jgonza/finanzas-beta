# Finanzas Beta

App de finanzas personales multiusuario para Jorge y Paula — patrimonio, ahorro, gastos compartidos y compromisos.

## Stack

- **Next.js 16** (App Router) + TypeScript + Tailwind CSS
- **Supabase** — Auth, PostgreSQL, RLS
- **Vercel** — hosting
- Vitest + Playwright

## Desarrollo local

### Requisitos

- Node.js 20+
- Docker Desktop (Supabase local)

### Arranque

```bash
npm install
npm run db:start
npx supabase status -o env >> .env.local   # o copia desde .env.local.example
npm run db:reset && npm run db:seed
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

### Credenciales dev (tras seed)

| Usuario | Email | Contraseña |
|---------|-------|------------|
| Jorge | jorgekranjcar@gmail.com | `FinanzasBeta2026!` |
| Paula | paula.buleo.iranzo@gmail.com | `FinanzasBeta2026!` |

## Producción

Guía completa: **[docs/DEPLOY.md](docs/DEPLOY.md)**

Resumen:

1. Repo en GitHub
2. Proyecto Supabase → `npm run db:push`
3. `npm run seed:prod` (desde local, con service role)
4. Vercel con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## Scripts

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build producción |
| `npm run lint` / `typecheck` | Calidad de código |
| `npm run test:unit` | Tests unitarios |
| `npm run test:integration` | Tests con Supabase local |
| `npm run test:e2e` | Playwright (móvil) |
| `npm run db:push` | Migraciones → Supabase remoto |
| `npm run seed:prod` | Seed en producción (local) |
| `npm run verify:deploy` | Comprobar env de prod |

## Funcionalidad

### Home
- Patrimonio neto y proyectado
- Disponible real (líquido − compromisos 30 días)
- Ahorro mensual
- Balance compartido Jorge–Paula
- Objetivo liquidez 25.000 €
- Próximos compromisos

### Movimientos (`/add`, `/movements`)
- Ingresos, gastos, transferencias, reembolsos, inversiones
- Gastos compartidos con reparto (50/50, proporcional, 100 %, personalizado)
- Consecuencia sobre ahorro mensual

### Compartido (`/shared`)
- Balance derivado del ledger (**188,29 €** histórico)
- Liquidaciones, reglas de reparto editables

### Patrimonio (`/wealth`)
- BTC Revolut + wallet fría (valoración mercado)
- RSUs Amazon (3.868,70 € + 30.304,81 € proyectado)
- Fianza, Nexus, Amazon pendiente, saldo relacional

### Privacidad
- RLS: Paula no ve cuentas/activos privados de Jorge
- Cuenta conjunta operativa para ambos

## Datos de Jorge (seed)

| Concepto | Importe |
|----------|---------|
| Cuentas (titularidad) | 15.249,62 € |
| Paula debe a Jorge | 188,29 € |
| Patrimonio neto | ~24.000 € |
| RSUs disponibles | 3.868,70 € |

## Estructura

```
src/app/          # Rutas Next.js
src/components/   # UI
src/lib/          # Lógica, data, actions
supabase/         # Migraciones SQL
scripts/          # Seed y utilidades
tests/            # Integración + E2E
```

## Licencia

Privado — uso personal.
