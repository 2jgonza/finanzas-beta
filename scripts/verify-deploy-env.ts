/**
 * Validates environment before production deploy / seed.
 * Run: npm run verify:deploy
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

const url =
  process.env.SUPABASE_URL ??
  process.env.NEXT_PUBLIC_SUPABASE_URL ??
  '';
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

let ok = true;

function fail(msg: string) {
  console.error(`✗ ${msg}`);
  ok = false;
}

function pass(msg: string) {
  console.log(`✓ ${msg}`);
}

console.log('Verificando entorno de despliegue…\n');

if (!url) fail('Falta NEXT_PUBLIC_SUPABASE_URL o SUPABASE_URL');
else if (url.includes('127.0.0.1') || url.includes('localhost')) {
  fail('URL apunta a local — usa el proyecto Supabase de producción');
} else pass(`Supabase URL: ${url}`);

if (!anon || anon.length < 20) fail('Falta o es inválida NEXT_PUBLIC_SUPABASE_ANON_KEY');
else pass('Anon key presente');

if (serviceRole) pass('Service role presente (solo para seed local)');
else console.log('○ Service role no definida (necesaria solo para seed:prod)');

if (process.env.DEV_SEED_PASSWORD === 'FinanzasBeta2026!') {
  console.warn('⚠ DEV_SEED_PASSWORD sigue siendo la de desarrollo — usa una contraseña fuerte en prod');
}

console.log(ok ? '\n✅ Listo para desplegar / sembrar' : '\n❌ Corrige los errores antes de continuar');
process.exit(ok ? 0 : 1);
