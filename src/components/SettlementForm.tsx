'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSettlement } from '@/lib/actions/shared';
import { formatCurrency } from '@/lib/finance/accounts';

interface SettlementFormProps {
  relationshipId: string;
  currentUserId: string;
  otherUserId: string;
  balance: number;
  otherName: string;
  accounts: { account_id: string; name: string }[];
}

export function SettlementForm({
  relationshipId,
  currentUserId,
  otherUserId,
  balance,
  otherName,
  accounts,
}: SettlementFormProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.account_id ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (balance >= -0.01) return null;

  const amount = Math.abs(balance);

  async function handleSettle() {
    setLoading(true);
    setError(null);

    const result = await createSettlement({
      relationshipId,
      fromUserId: currentUserId,
      toUserId: otherUserId,
      amount,
      accountId,
      settledAt: new Date().toISOString(),
      description: `Liquidación con ${otherName}`,
    });

    setLoading(false);
    if (!result.success) {
      setError(result.error);
      return;
    }

    setOpen(false);
    router.refresh();
  }

  return (
    <section className="rounded-xl border border-stone-200 bg-stone-50 p-4">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="w-full rounded-xl bg-white border border-stone-300 py-2.5 text-sm font-medium text-stone-700"
        >
          Liquidar {formatCurrency(amount)} con {otherName}
        </button>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-stone-600">
            Liquidar {formatCurrency(amount)} — no afecta al ahorro mensual
          </p>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="w-full rounded-xl border border-stone-300 px-4 py-3"
          >
            {accounts.map((a) => (
              <option key={a.account_id} value={a.account_id}>{a.name}</option>
            ))}
          </select>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={handleSettle}
              disabled={loading}
              className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-white font-medium disabled:opacity-50"
            >
              {loading ? 'Procesando…' : 'Confirmar'}
            </button>
            <button onClick={() => setOpen(false)} className="rounded-xl border px-4">
              Cancelar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
