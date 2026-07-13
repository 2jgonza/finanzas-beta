'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AccountBalance } from '@/lib/types/database';
import type { Asset, Category } from '@/lib/types/transactions';
import { ADD_TYPE_OPTIONS } from '@/lib/finance/transaction-display';
import {
  createExpense,
  createIncome,
  createTransfer,
  createInvestment,
  createReimbursement,
  createAsset,
} from '@/lib/actions/transactions';
import { createSharedExpense } from '@/lib/actions/shared';
import { buildSplitRuleOptions } from '@/lib/schemas/shared';
import { previewSharedExpense } from '@/lib/finance/shared-display';
import type { RelationshipMemberInfo } from '@/lib/types/shared';

type AddType = (typeof ADD_TYPE_OPTIONS)[number]['value'];

interface AddTransactionFormProps {
  accounts: AccountBalance[];
  categories: Category[];
  assets: Asset[];
  receivables: (Asset & { balance: number })[];
  relationships?: { id: string; name: string; members: RelationshipMemberInfo[] }[];
  currentUserId?: string;
  proportionalRule?: { jorge: number; paula: number };
}

export function AddTransactionForm({
  accounts,
  categories,
  assets,
  receivables,
  relationships = [],
  currentUserId = '',
  proportionalRule = { jorge: 68.62, paula: 31.38 },
}: AddTransactionFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState<'individual' | 'shared'>('individual');
  const [type, setType] = useState<AddType>('expense');
  const [amount, setAmount] = useState('');
  const [principal, setPrincipal] = useState('');
  const [fee, setFee] = useState('0');
  const [description, setDescription] = useState('');
  const [occurredAt, setOccurredAt] = useState(
    new Date().toISOString().slice(0, 16),
  );
  const [accountId, setAccountId] = useState(accounts[0]?.account_id ?? '');
  const [fromAccountId, setFromAccountId] = useState(accounts[0]?.account_id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.account_id ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [assetId, setAssetId] = useState(assets[0]?.id ?? '');
  const [receivableId, setReceivableId] = useState(receivables[0]?.id ?? '');
  const [relationshipId, setRelationshipId] = useState(relationships[0]?.id ?? '');
  const [paidByUserId, setPaidByUserId] = useState(currentUserId);
  const [splitRule, setSplitRule] = useState<string>('proportional');
  const [customJorgePct, setCustomJorgePct] = useState('50');
  const [customPaulaPct, setCustomPaulaPct] = useState('50');
  const [newAssetName, setNewAssetName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const incomeCategories = categories.filter((c) => c.category_type === 'income');
  const expenseCategories = categories.filter((c) => c.category_type === 'expense');
  const investmentAssets = assets.filter((a) => a.asset_type !== 'receivable');

  const selectedRelationship = relationships.find((r) => r.id === relationshipId);
  const jorgeMember = selectedRelationship?.members.find((m) => m.display_name === 'Jorge');
  const paulaMember = selectedRelationship?.members.find((m) => m.display_name === 'Paula');
  const jorgeUserId = jorgeMember?.user_id ?? selectedRelationship?.members[0]?.user_id ?? '';
  const paulaUserId = paulaMember?.user_id ?? selectedRelationship?.members[1]?.user_id ?? '';

  const splitOptions = buildSplitRuleOptions(proportionalRule.jorge, proportionalRule.paula);

  const effectiveJorgePct =
    splitRule === 'custom' ? parseFloat(customJorgePct) : splitRule === 'proportional' ? proportionalRule.jorge : undefined;
  const effectivePaulaPct =
    splitRule === 'custom' ? parseFloat(customPaulaPct) : splitRule === 'proportional' ? proportionalRule.paula : undefined;

  async function handleCreateAsset() {
    if (!newAssetName.trim()) return;
    const result = await createAsset(newAssetName.trim(), 'btc');
    if (result.success) {
      setAssetId(result.data);
      setNewAssetName('');
      router.refresh();
    } else {
      setError(result.error);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const occurredAtIso = new Date(occurredAt).toISOString();
    let result;

    if (mode === 'shared' && type === 'expense' && relationshipId) {
      result = await createSharedExpense({
        relationshipId,
        paidByUserId: paidByUserId || currentUserId,
        accountId,
        amount: parseFloat(amount),
        occurredAt: occurredAtIso,
        description,
        ruleType: splitRule as '50_50' | 'proportional' | '100_jorge' | '100_paula' | 'custom',
        categoryId: categoryId || undefined,
        jorgePct: effectiveJorgePct,
        paulaPct: effectivePaulaPct,
        jorgeUserId,
        paulaUserId,
      });
      setLoading(false);
      if (!result.success) {
        setError(result.error);
        return;
      }
      router.push('/shared');
      router.refresh();
      return;
    }

    switch (type) {
      case 'expense':
        result = await createExpense({
          accountId,
          amount: parseFloat(amount),
          occurredAt: occurredAtIso,
          description,
          categoryId: categoryId || undefined,
        });
        break;
      case 'income':
        result = await createIncome({
          accountId,
          amount: parseFloat(amount),
          occurredAt: occurredAtIso,
          description,
          categoryId: categoryId || undefined,
        });
        break;
      case 'transfer':
        result = await createTransfer({
          fromAccountId,
          toAccountId,
          amount: parseFloat(amount),
          occurredAt: occurredAtIso,
          description: description || 'Transferencia',
        });
        break;
      case 'investment':
        result = await createInvestment({
          accountId,
          assetId,
          principal: parseFloat(principal),
          fee: parseFloat(fee) || 0,
          occurredAt: occurredAtIso,
          description,
          categoryId: categoryId || undefined,
        });
        break;
      case 'reimbursement':
        result = await createReimbursement({
          accountId,
          receivableAssetId: receivableId,
          amount: parseFloat(amount),
          occurredAt: occurredAtIso,
          description,
        });
        break;
    }

    setLoading(false);

    if (!result?.success) {
      setError(result?.error ?? 'Error desconocido');
      return;
    }

    router.push('/movements');
    router.refresh();
  }

  const savingsImpact = (() => {
    if (mode === 'shared' && type === 'expense') {
      const preview = previewSharedExpense(
        parseFloat(amount) || 0,
        splitRule,
        effectiveJorgePct,
        effectivePaulaPct,
      );
      const myAlloc = currentUserId === jorgeUserId ? preview.jorge : preview.paula;
      return -myAlloc;
    }
    if (type === 'expense') return -(parseFloat(amount) || 0);
    if (type === 'income') return parseFloat(amount) || 0;
    if (type === 'investment') return -(parseFloat(fee) || 0);
    return 0;
  })();

  const sharedPreview =
    mode === 'shared' && type === 'expense' && amount
      ? previewSharedExpense(parseFloat(amount), splitRule, effectiveJorgePct, effectivePaulaPct)
      : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {relationships.length > 0 && type === 'expense' && (
        <div className="flex rounded-xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setMode('individual')}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${mode === 'individual' ? 'bg-white shadow' : 'text-stone-500'}`}
          >
            Individual
          </button>
          <button
            type="button"
            onClick={() => setMode('shared')}
            className={`flex-1 rounded-lg py-2 text-sm font-medium ${mode === 'shared' ? 'bg-white shadow' : 'text-stone-500'}`}
          >
            Compartido
          </button>
        </div>
      )}

      {mode === 'individual' && (
      <div className="flex gap-2 overflow-x-auto pb-1">
        {ADD_TYPE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setType(opt.value)}
            className={`flex shrink-0 flex-col items-center gap-1 rounded-xl px-4 py-3 text-xs transition ${
              type === opt.value
                ? 'bg-emerald-600 text-white'
                : 'bg-white text-stone-600 border border-stone-200'
            }`}
          >
            <span className="text-lg">{opt.icon}</span>
            <span className="font-medium">{opt.label}</span>
          </button>
        ))}
      </div>
      )}

      {mode === 'shared' && (
        <>
          <Field label="Relación">
            <select value={relationshipId} onChange={(e) => setRelationshipId(e.target.value)} className={inputClass}>
              {relationships.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Quién pagó">
            <select value={paidByUserId} onChange={(e) => setPaidByUserId(e.target.value)} className={inputClass}>
              {selectedRelationship?.members.map((m) => (
                <option key={m.user_id} value={m.user_id}>{m.display_name}</option>
              ))}
            </select>
          </Field>
          <Field label="Regla de reparto">
            <select value={splitRule} onChange={(e) => setSplitRule(e.target.value)} className={inputClass}>
              {splitOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </Field>
          {splitRule === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Jorge %">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={customJorgePct}
                  onChange={(e) => {
                    setCustomJorgePct(e.target.value);
                    const j = parseFloat(e.target.value);
                    if (!isNaN(j)) setCustomPaulaPct((100 - j).toFixed(2));
                  }}
                  className={inputClass}
                />
              </Field>
              <Field label="Paula %">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={customPaulaPct}
                  onChange={(e) => setCustomPaulaPct(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          )}
        </>
      )}

      {(type === 'expense' || type === 'income' || type === 'transfer' || type === 'reimbursement') && (
        <Field label="Importe (€)">
          <input
            type="number"
            step="0.01"
            min="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
      )}

      {type === 'investment' && (
        <>
          <Field label="Principal invertido (€)">
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field label="Comisión (€)">
            <input
              type="number"
              step="0.01"
              min="0"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              className={inputClass}
            />
          </Field>
        </>
      )}

      <Field label="Fecha">
        <input
          type="datetime-local"
          value={occurredAt}
          onChange={(e) => setOccurredAt(e.target.value)}
          required
          className={inputClass}
        />
      </Field>

      <Field label="Descripción">
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
          placeholder="Comercio o concepto"
          className={inputClass}
        />
      </Field>

      {type === 'transfer' ? (
        <>
          <Field label="Cuenta origen">
            <select value={fromAccountId} onChange={(e) => setFromAccountId(e.target.value)} className={inputClass}>
              {accounts.map((a) => (
                <option key={a.account_id} value={a.account_id}>{a.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Cuenta destino">
            <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} className={inputClass}>
              {accounts.map((a) => (
                <option key={a.account_id} value={a.account_id}>{a.name}</option>
              ))}
            </select>
          </Field>
        </>
      ) : (
        <Field label="Cuenta">
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className={inputClass}>
            {accounts.map((a) => (
              <option key={a.account_id} value={a.account_id}>{a.name}</option>
            ))}
          </select>
        </Field>
      )}

      {type === 'expense' && mode === 'individual' && (
        <Field label="Categoría">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            <option value="">Sin categoría</option>
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
          </select>
        </Field>
      )}

      {type === 'income' && (
        <Field label="Categoría">
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
            <option value="">Sin categoría</option>
            {incomeCategories.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
          </select>
        </Field>
      )}

      {type === 'investment' && (
        <Field label="Activo">
          <select value={assetId} onChange={(e) => setAssetId(e.target.value)} className={inputClass}>
            {investmentAssets.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newAssetName}
              onChange={(e) => setNewAssetName(e.target.value)}
              placeholder="Nuevo activo (ej. BTC Revolut)"
              className={inputClass}
            />
            <button
              type="button"
              onClick={handleCreateAsset}
              className="shrink-0 rounded-xl border border-stone-300 px-3 text-sm"
            >
              Crear
            </button>
          </div>
        </Field>
      )}

      {type === 'reimbursement' && (
        <Field label="Crédito a cobrar">
          <select value={receivableId} onChange={(e) => setReceivableId(e.target.value)} className={inputClass}>
            {receivables.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.balance.toFixed(2)} € pendiente)
              </option>
            ))}
          </select>
        </Field>
      )}

      {sharedPreview && (
        <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900 space-y-1">
          <p>Jorge: {sharedPreview.jorge.toFixed(2)} € · Paula: {sharedPreview.paula.toFixed(2)} €</p>
          {paidByUserId === jorgeUserId && sharedPreview.paula > 0 && (
            <p>Paula te debe <strong>{sharedPreview.paula.toFixed(2)} €</strong></p>
          )}
          {paidByUserId === paulaUserId && sharedPreview.jorge > 0 && (
            <p>Jorge debe <strong>{sharedPreview.jorge.toFixed(2)} €</strong></p>
          )}
        </div>
      )}

      {savingsImpact !== 0 && (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Este movimiento {savingsImpact < 0 ? 'reduce' : 'aumenta'} tu ahorro del mes en{' '}
          <strong>{Math.abs(savingsImpact).toFixed(2)} €</strong>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-xl bg-emerald-600 py-3.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
      >
        {loading ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-stone-700">{label}</label>
      {children}
    </div>
  );
}

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-stone-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20';
