# Despliegue en producción — finanzas-beta

Guía paso a paso: Supabase (PostgreSQL + Auth) + Vercel (Next.js).

## Resumen

| Componente | Dónde |
|------------|--------|
| App Next.js | [Vercel](https://vercel.com) |
| Base de datos + Auth | [Supabase](https://supabase.com) |
| Código | GitHub |
| Migraciones | `supabase db push` desde tu máquina |
| Datos reales | `npm run seed:prod` (una vez, desde local) |

---

## 1. GitHub

```bash
cd finanzas-beta
git init
git add .
git commit -m "Initial commit — finanzas-beta beta completa"

# Crear repo en GitHub (UI o gh CLI) y enlazar:
git remote add origin git@github.com:TU_USUARIO/finanzas-beta.git
git branch -M main
git push -u origin main
```

---

## 2. Supabase — proyecto producción

1. [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**
   - Nombre: `finanzas-beta`
   - Región: **West EU (Frankfurt)** o la más cercana
   - Contraseña de DB: guárdala en un gestor de contraseñas

2. Instala CLI y enlaza (si no lo tienes):

```bash
npx supabase login
npx supabase link --project-ref TU_PROJECT_REF
```

El `project-ref` está en Project Settings → General.

3. Aplica migraciones:

```bash
npm run db:push
```

Comprueba en el dashboard → **Database → Migrations** que aparecen las 7 migraciones.

4. **Authentication → URL Configuration**

| Campo | Valor |
|-------|--------|
| Site URL | `https://TU-DOMINIO.vercel.app` |
| Redirect URLs | `https://TU-DOMINIO.vercel.app/**` |

5. Copia claves (Project Settings → API):

- `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
- `anon` `public` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `service_role` → solo local, para seed (nunca en Vercel)

---

## 3. Seed de datos reales (una sola vez)

Ejecuta **desde tu máquina**, no en Vercel:

```bash
export SUPABASE_URL="https://TU_REF.supabase.co"
export SUPABASE_SERVICE_ROLE_KEY="tu-service-role-key"
export DEV_SEED_PASSWORD="ContraseñaFuerteProd2026!"

npm run seed:prod
```

Esto crea:

- Jorge y Paula con cuentas, relación, ledger histórico (188,29 €)
- Patrimonio (BTC, RSUs, fianza, Nexus, Amazon…)
- Compromisos y objetivo 25.000 €

**Importante:** Cambia las contraseñas tras el primer acceso o usa desde el inicio una contraseña que solo conozcáis vosotros.

---

## 4. Vercel

1. [vercel.com](https://vercel.com) → **Add New Project** → importa el repo de GitHub.

2. Framework: **Next.js** (auto-detectado).

3. **Environment Variables** (Production):

| Variable | Valor |
|----------|--------|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clave `anon` |

No añadas `SUPABASE_SERVICE_ROLE_KEY` ni `DEV_SEED_PASSWORD` en Vercel.

4. Deploy → obtendrás `https://finanzas-beta-xxx.vercel.app`.

5. Vuelve a Supabase Auth y actualiza **Site URL** con la URL final de Vercel.

---

## 5. Verificación post-deploy

```bash
# Comprobar variables locales de prod (opcional)
npm run verify:deploy
```

Checklist manual:

- [ ] Login Jorge y Paula desde el móvil
- [ ] Home: patrimonio neto, disponible real, compromisos
- [ ] `/shared`: balance 188,29 € (Paula debe a Jorge)
- [ ] `/wealth`: RSUs 3.868,70 € + proyectado
- [ ] Paula no ve cuentas privadas de Jorge
- [ ] Registrar un gasto y ver consecuencia en ahorro

---

## 6. Backups

En Supabase Dashboard → **Database → Backups**:

- Plan Free: backups diarios (7 días)
- Plan Pro: point-in-time recovery

Para export manual:

```bash
npx supabase db dump --linked -f backup-$(date +%Y%m%d).sql
```

---

## 7. CI (GitHub Actions)

Cada push a `main` ejecuta lint, typecheck, tests unitarios y build (ver `.github/workflows/ci.yml`).

Los tests de integración requieren Supabase local y no corren en CI por defecto.

---

## 8. Comandos útiles

| Comando | Uso |
|---------|-----|
| `npm run db:push` | Subir migraciones a Supabase linked |
| `npm run seed:prod` | Seed en remoto (con env de prod) |
| `npm run verify:deploy` | Validar env antes de desplegar |
| `npm run test:integration:fresh` | Solo local — resetea DB |

---

## 9. Dominio propio (opcional)

Vercel → Project → Settings → Domains → añade tu dominio y configura DNS.

Actualiza Site URL y Redirect URLs en Supabase Auth.
