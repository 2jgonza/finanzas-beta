import Link from 'next/link';
import { formatCurrency } from '@/lib/finance/accounts';
import { formatBalanceMessage } from '@/lib/finance/shared-display';
import type { HomeSummary } from '@/lib/types/home';
import type { RelationshipWithBalance } from '@/lib/types/shared';

interface HomeDashboardProps {
  displayName: string;
  summary: HomeSummary;
  relationships: RelationshipWithBalance[];
  monthLabel: string;
  currentSavings: { income_total: number; expense_total: number; savings: number };
  previousSavings: number;
}

export function HomeDashboard({
  displayName,
  summary,
  relationships,
  monthLabel,
  currentSavings,
  previousSavings,
}: HomeDashboardProps) {
  const primaryGoal = summary.goals[0];
  const goalProgress = primaryGoal
    ? Math.min(100, Math.round((summary.liquidityTotal / primaryGoal.target_amount) * 100))
    : 0;

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      <header className="mb-6">
        <p className="text-sm text-stone-500">Hola,</p>
        <h1 className="text-2xl font-semibold text-stone-900">{displayName}</h1>
      </header>

      <section className="mb-4 rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-700 p-5 text-white shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-indigo-100">Patrimonio neto</p>
            <p className="mt-1 text-3xl font-bold tracking-tight">
              {formatCurrency(summary.netWorth.current_total)}
            </p>
            <p className="mt-2 text-xs text-indigo-200">
              Proyectado {formatCurrency(summary.netWorth.projected_total)}
            </p>
          </div>
          <Link href="/wealth" className="shrink-0 text-xs font-medium text-indigo-100 underline">
            Detalle
          </Link>
        </div>
      </section>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <p className="text-xs text-stone-500">Disponible real</p>
          <p className="mt-1 text-lg font-bold text-stone-900">
            {formatCurrency(summary.disponibleReal)}
          </p>
          <p className="mt-1 text-[10px] text-stone-400">Líquido − compromisos 30 días</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-xs text-emerald-700">Ahorro {monthLabel}</p>
          <p className={`mt-1 text-lg font-bold ${currentSavings.savings >= 0 ? 'text-emerald-800' : 'text-amber-800'}`}>
            {formatCurrency(currentSavings.savings)}
          </p>
          {previousSavings !== 0 && (
            <p className="mt-1 text-[10px] text-emerald-600">
              Mes anterior: {formatCurrency(previousSavings)}
            </p>
          )}
        </div>
      </div>

      {relationships.length > 0 && (
        <section className="mb-4">
          {relationships.map((rel) => {
            const msg = formatBalanceMessage(rel.balance, rel.other_member_name);
            return (
              <Link
                key={rel.id}
                href="/shared"
                className="block rounded-xl border border-stone-200 bg-white p-4 transition hover:border-emerald-300"
              >
                <p className="text-xs text-stone-500">Balance compartido</p>
                <p className={`mt-1 text-lg font-semibold ${msg.className}`}>{msg.text}</p>
              </Link>
            );
          })}
        </section>
      )}

      {primaryGoal && (
        <section className="mb-4 rounded-xl border border-stone-200 bg-white p-4">
          <div className="flex justify-between gap-2 text-sm">
            <p className="font-medium text-stone-900">{primaryGoal.name}</p>
            <p className="text-stone-500">
              {formatCurrency(summary.liquidityTotal)} / {formatCurrency(primaryGoal.target_amount)}
            </p>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-indigo-500 transition-all"
              style={{ width: `${goalProgress}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-stone-500">{goalProgress}% de liquidez libre</p>
        </section>
      )}

      {summary.upcomingCommitments.length > 0 && (
        <section className="mb-4">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Próximos compromisos
          </h2>
          <div className="space-y-2">
            {summary.upcomingCommitments.slice(0, 5).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-stone-900">{c.name}</p>
                  <p className="text-xs text-stone-500">
                    {c.next_due_date ?? 'Sin fecha'}
                    {c.scope === 'shared' && ' · compartido'}
                    {c.is_variable && ' · variable'}
                  </p>
                </div>
                <p className="font-semibold text-stone-800">
                  {c.amount != null ? formatCurrency(c.amount) : '—'}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/add"
          className="rounded-xl bg-emerald-600 py-3 text-center text-sm font-semibold text-white shadow-sm"
        >
          + Registrar gasto
        </Link>
        <Link
          href="/movements"
          className="rounded-xl border border-stone-300 bg-white py-3 text-center text-sm font-semibold text-stone-700"
        >
          Ver movimientos
        </Link>
      </div>
    </div>
  );
}
