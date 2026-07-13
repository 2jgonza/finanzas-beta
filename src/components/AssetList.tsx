import Link from 'next/link';
import { formatCurrency } from '@/lib/finance/accounts';
import { formatAssetType } from '@/lib/finance/wealth';
import type { NetWorthLineItem, NetWorthExcludedItem } from '@/lib/types/wealth';

interface AssetListProps {
  items: NetWorthLineItem[];
  excluded: NetWorthExcludedItem[];
}

export function AssetList({ items, excluded }: AssetListProps) {
  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
          Activos incluidos
        </h2>
        {items.length === 0 ? (
          <p className="text-sm text-stone-500">Sin activos valorados</p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <AssetRow key={`${item.name}-${item.asset_id ?? item.category}`} item={item} />
            ))}
          </div>
        )}
      </section>

      {excluded.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Información / excluidos del neto
          </h2>
          <div className="space-y-2">
            {excluded.map((item) => (
              <ExcludedRow key={item.asset_id} item={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AssetRow({ item }: { item: NetWorthLineItem }) {
  const inner = (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4">
      <div className="min-w-0">
        <p className="font-medium text-stone-900">{item.name}</p>
        <p className="text-xs text-stone-500">{formatAssetType(item.asset_type)}</p>
      </div>
      <p className="shrink-0 font-semibold text-stone-900">
        {formatCurrency(item.amount)}
      </p>
    </div>
  );

  if (item.asset_id) {
    return (
      <Link href={`/wealth/assets/${item.asset_id}`} className="block transition hover:opacity-90">
        {inner}
      </Link>
    );
  }

  return inner;
}

function ExcludedRow({ item }: { item: NetWorthExcludedItem }) {
  const label =
    item.reason === 'pending_valuation'
      ? 'Valoración pendiente'
      : item.reason === 'informational_only'
        ? 'Solo informativo'
        : item.reason;

  return (
    <Link
      href={`/wealth/assets/${item.asset_id}`}
      className="block rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4 transition hover:border-stone-400"
    >
      <div className="flex justify-between gap-3">
        <div>
          <p className="font-medium text-stone-700">{item.name}</p>
          <p className="text-xs text-stone-500">{label}</p>
          {item.note && <p className="mt-1 text-xs text-stone-400">{item.note}</p>}
        </div>
        {item.amount != null && (
          <p className="text-sm text-stone-500">{formatCurrency(item.amount)}</p>
        )}
      </div>
    </Link>
  );
}
