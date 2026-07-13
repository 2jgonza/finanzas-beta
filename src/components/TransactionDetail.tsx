'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { deleteTransaction, updateTransaction } from '@/lib/actions/transactions';
import { formatCurrency } from '@/lib/finance/accounts';
import { formatTransactionDate, typeLabel } from '@/lib/finance/transaction-display';
import type { TransactionWithDetails, Category } from '@/lib/types/transactions';

interface TransactionDetailProps {
  transaction: TransactionWithDetails;
  categories: Category[];
  accountNames: Record<string, string>;
}

export function TransactionDetail({
  transaction: tx,
  categories,
  accountNames,
}: TransactionDetailProps) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [description, setDescription] = useState(tx.description);
  const [occurredAt, setOccurredAt] = useState(tx.occurred_at.slice(0, 16));
  const [categoryId, setCategoryId] = useState(tx.category_id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleDelete() {
    if (!confirm('¿Eliminar este movimiento?')) return;
    setLoading(true);
    const result = await deleteTransaction(tx.id);
    setLoading(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    router.push('/movements');
    router.refresh();
  }

  async function handleSave() {
    setLoading(true);
    setError(null);
    const result = await updateTransaction({
      transactionId: tx.id,
      description,
      categoryId: categoryId || null,
      occurredAt: new Date(occurredAt).toISOString(),
    });
    setLoading(false);
    if (!result.success) {
      setError(result.error);
      return;
    }
    setEditing(false);
    router.refresh();
  }

  const relevantCategories = categories.filter(
    (c) =>
      (tx.type === 'income' && c.category_type === 'income') ||
      (tx.type === 'expense' && c.category_type === 'expense') ||
      tx.type === 'investment',
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-stone-200 bg-white p-5">
        <p className="text-sm text-stone-500">{typeLabel(tx.type)}</p>

        {editing ? (
          <div className="mt-3 space-y-3">
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-4 py-3"
            />
            <input
              type="datetime-local"
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-4 py-3"
            />
            {relevantCategories.length > 0 && (
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-4 py-3"
              >
                <option value="">Sin categoría</option>
                {relevantCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={loading}
                className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-white font-medium"
              >
                Guardar
              </button>
              <button
                onClick={() => setEditing(false)}
                className="rounded-xl border border-stone-300 px-4 py-2.5"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="mt-1 text-xl font-semibold text-stone-900">{tx.description}</h1>
            <p className="mt-1 text-sm text-stone-500">
              {formatTransactionDate(tx.occurred_at)}
              {tx.category ? ` · ${tx.category.name}` : ''}
            </p>
          </>
        )}
      </div>

      {tx.legs && tx.legs.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Partidas
          </h2>
          <div className="space-y-2">
            {tx.legs.map((leg) => (
              <div
                key={leg.id}
                className="flex justify-between rounded-xl border border-stone-200 bg-white p-3 text-sm"
              >
                <span className="text-stone-600">
                  {leg.account_id
                    ? accountNames[leg.account_id] ?? 'Cuenta'
                    : 'Activo'}
                  {' · '}
                  {leg.leg_type === 'debit' ? 'Entrada' : 'Salida'}
                </span>
                <span className="font-medium">
                  {leg.leg_type === 'debit' ? '+' : '−'}
                  {formatCurrency(Number(leg.amount))}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tx.allocations && tx.allocations.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Impacto en ahorro
          </h2>
          <div className="rounded-xl border border-stone-200 bg-white p-4 text-sm">
            {tx.type === 'income' ? '+' : '−'}
            {formatCurrency(Number(tx.allocations[0].allocated_amount))}
          </div>
        </section>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      {!editing && (
        <div className="flex gap-3">
          <button
            onClick={() => setEditing(true)}
            className="flex-1 rounded-xl border border-stone-300 bg-white py-3 font-medium text-stone-700"
          >
            Editar
          </button>
          <button
            onClick={handleDelete}
            disabled={loading}
            className="flex-1 rounded-xl border border-red-200 bg-red-50 py-3 font-medium text-red-700"
          >
            Eliminar
          </button>
        </div>
      )}
    </div>
  );
}
