import Link from 'next/link';
import { formatCurrency } from '@/lib/finance/accounts';
import { formatAssetType } from '@/lib/finance/wealth';
import type { AssetWithDetails } from '@/lib/types/wealth';

interface AssetDetailViewProps {
  asset: AssetWithDetails;
}

export function AssetDetailView({ asset }: AssetDetailViewProps) {
  const meta = asset.metadata;
  const displayAmount =
    asset.ledger_balance != null && asset.ledger_balance > 0
      ? asset.ledger_balance
      : asset.current_valuation;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/wealth" className="text-sm text-indigo-600">
          ← Patrimonio
        </Link>
        <h1 className="mt-2 text-xl font-semibold text-stone-900">{asset.name}</h1>
        <p className="text-sm text-stone-500">{formatAssetType(asset.asset_type)}</p>
      </div>

      <section className="rounded-2xl border border-stone-200 bg-white p-5">
        {displayAmount != null ? (
          <>
            <p className="text-sm text-stone-500">Valor en patrimonio</p>
            <p className="mt-1 text-2xl font-bold text-stone-900">
              {formatCurrency(displayAmount)}
            </p>
          </>
        ) : (
          <>
            <p className="text-sm text-amber-700">Valoración actual pendiente</p>
            <p className="mt-1 text-lg font-medium text-stone-700">
              Sin valoración fiable disponible
            </p>
          </>
        )}
        {asset.valuation_source === 'pending' && (
          <p className="mt-2 text-xs text-amber-600">
            El coste histórico no se usa como valoración actual.
          </p>
        )}
      </section>

      {asset.asset_type === 'rsu' && <RsuDetail meta={meta} vesting={asset.vesting_events} />}

      {asset.asset_type === 'deposit' && typeof meta.breakdown === 'object' && meta.breakdown != null && (
        <section className="rounded-xl border border-stone-200 bg-white p-4 text-sm">
          <p className="font-medium text-stone-900">Desglose</p>
          <p className="mt-2 text-stone-600">
            Fianza: {formatCurrency(Number((meta.breakdown as { fianza: number }).fianza))}
          </p>
          <p className="text-stone-600">
            Depósito: {formatCurrency(Number((meta.breakdown as { deposito: number }).deposito))}
          </p>
          <p className="mt-2 text-xs text-stone-400">Incluido en patrimonio, no en liquidez.</p>
        </section>
      )}

      {asset.asset_type === 'cold_btc' && (
        <section className="rounded-xl border border-stone-200 bg-white p-4 text-sm">
          <p className="font-medium text-stone-900">Posición</p>
          {meta.btc_units != null && (
            <p className="mt-2 text-stone-600">{Number(meta.btc_units)} BTC</p>
          )}
          {meta.cost_basis_eur != null && (
            <p className="text-stone-500">
              Coste histórico: {formatCurrency(Number(meta.cost_basis_eur))}
            </p>
          )}
          {displayAmount != null && meta.cost_basis_eur != null && (
            <p className="mt-2 text-stone-600">
              Variación: {formatCurrency(displayAmount - Number(meta.cost_basis_eur))}
            </p>
          )}
        </section>
      )}

      {asset.asset_type === 'long_term_info' && (
        <section className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4 text-sm">
          <p className="font-medium text-stone-700">No cuenta en patrimonio neto</p>
          {meta.note != null && <p className="mt-2 text-stone-500">{String(meta.note)}</p>}
          {meta.fiscal_status != null && (
            <p className="mt-1 text-xs text-stone-400">
              Fiscalidad: {String(meta.fiscal_status).replace(/_/g, ' ')}
            </p>
          )}
        </section>
      )}

      {asset.valuations.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Historial de valoraciones
          </h2>
          <div className="space-y-2">
            {asset.valuations.map((v) => (
              <div
                key={v.id}
                className="flex justify-between rounded-lg border border-stone-100 bg-white px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-medium text-stone-800">{v.valued_at}</p>
                  <p className="text-xs capitalize text-stone-500">{v.source}</p>
                </div>
                <p className="font-semibold">
                  {v.source === 'pending' ? 'Pendiente' : formatCurrency(v.amount)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function RsuDetail({
  meta,
  vesting,
}: {
  meta: Record<string, unknown>;
  vesting: AssetWithDetails['vesting_events'];
}) {
  const pending = vesting.filter((v) => v.status === 'pending');
  const nextVest = pending[0];

  return (
    <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="font-semibold text-amber-950">Grant {String(meta.grant_id ?? '')}</h2>
      <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <Stat label="Total concedido" value={String(meta.total_granted ?? '—')} />
        <Stat label="Vested" value={String(meta.vested ?? '—')} />
        <Stat label="Disponibles" value={String(meta.available_units ?? '—')} />
        <Stat label="Pendientes" value={String(meta.pending_units ?? '—')} />
      </div>
      {nextVest && (
        <p className="mt-3 text-xs text-amber-800">
          Próximo vest: {nextVest.vest_date} — {nextVest.units} RSUs
          {nextVest.estimated_value != null && ` (~${formatCurrency(nextVest.estimated_value)})`}
        </p>
      )}

      {pending.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase text-amber-800">Calendario</p>
          <div className="mt-2 space-y-1">
            {pending.map((v) => (
              <div key={v.id} className="flex justify-between text-sm text-amber-900">
                <span>{v.vest_date}</span>
                <span>
                  {v.units} u.
                  {v.estimated_value != null && ` · ${formatCurrency(v.estimated_value)}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-amber-700">{label}</p>
      <p className="font-bold text-amber-950">{value}</p>
    </div>
  );
}
