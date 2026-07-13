import Link from 'next/link';
import { formatCurrency } from '@/lib/finance/accounts';
import type { NetWorth } from '@/lib/types/wealth';

interface WealthSummaryProps {
  netWorth: NetWorth;
}

export function WealthSummary({ netWorth }: WealthSummaryProps) {
  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-gradient-to-br from-indigo-600 to-indigo-700 p-5 text-white shadow-lg">
        <p className="text-sm font-medium text-indigo-100">Patrimonio actual</p>
        <p className="mt-1 text-3xl font-bold tracking-tight">
          {formatCurrency(netWorth.current_total)}
        </p>
        <p className="mt-3 text-sm text-indigo-100">
          Proyectado:{' '}
          <span className="font-semibold text-white">
            {formatCurrency(netWorth.projected_total)}
          </span>
          {netWorth.projected_additional > 0 && (
            <span className="text-indigo-200">
              {' '}(+{formatCurrency(netWorth.projected_additional)} RSUs pendientes)
            </span>
          )}
        </p>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-stone-500">
          Composición
        </h2>
        <div className="mt-3 space-y-2 text-sm">
          <BreakdownRow label="Cuentas (titularidad)" amount={netWorth.accounts_total} />
          <BreakdownRow label="Activos valorados" amount={netWorth.valued_assets_total} />
          <BreakdownRow label="Cuentas por cobrar" amount={netWorth.receivables_total} />
          {netWorth.relationship_favor > 0 && (
            <BreakdownRow label="Saldo relacional a favor" amount={netWorth.relationship_favor} />
          )}
          {netWorth.debts_total > 0 && (
            <BreakdownRow label="Deudas" amount={-netWorth.debts_total} negative />
          )}
        </div>
      </section>

      {netWorth.rsu_available > 0 && (
        <RsuPanel
          available={netWorth.rsu_available}
          projected={netWorth.rsu_projected}
        />
      )}
    </div>
  );
}

function BreakdownRow({
  label,
  amount,
  negative = false,
}: {
  label: string;
  amount: number;
  negative?: boolean;
}) {
  if (Math.abs(amount) < 0.01) return null;
  return (
    <div className="flex justify-between gap-3">
      <span className="text-stone-600">{label}</span>
      <span className={`font-medium ${negative ? 'text-red-600' : 'text-stone-900'}`}>
        {formatCurrency(amount)}
      </span>
    </div>
  );
}

function RsuPanel({ available, projected }: { available: number; projected: number }) {
  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="text-sm font-semibold text-amber-900">RSUs Amazon</h2>
      <div className="mt-2 grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-amber-700">Disponibles (actual)</p>
          <p className="text-lg font-bold text-amber-950">{formatCurrency(available)}</p>
        </div>
        <div>
          <p className="text-amber-700">Pendientes (proyectado)</p>
          <p className="text-lg font-bold text-amber-950">{formatCurrency(projected)}</p>
        </div>
      </div>
      <Link
        href="/wealth/assets"
        className="mt-3 inline-block text-xs font-medium text-amber-800 underline"
      >
        Ver calendario de vesting →
      </Link>
    </section>
  );
}
