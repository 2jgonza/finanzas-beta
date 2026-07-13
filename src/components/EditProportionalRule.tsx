'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateProportionalRule } from '@/lib/actions/shared';

interface EditProportionalRuleProps {
  relationshipId: string;
  jorgePct: number;
  paulaPct: number;
  reason: string | null;
}

export function EditProportionalRule({
  relationshipId,
  jorgePct: initialJorge,
  paulaPct: initialPaula,
  reason: initialReason,
}: EditProportionalRuleProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [jorgePct, setJorgePct] = useState(String(initialJorge));
  const [paulaPct, setPaulaPct] = useState(String(initialPaula));
  const [reason, setReason] = useState(initialReason ?? '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function syncPaula(jorge: string) {
    setJorgePct(jorge);
    const j = parseFloat(jorge);
    if (!isNaN(j)) setPaulaPct((100 - j).toFixed(2));
  }

  async function handleSave() {
    setLoading(true);
    setError(null);
    const result = await updateProportionalRule({
      relationshipId,
      jorgePercentage: parseFloat(jorgePct),
      paulaPercentage: parseFloat(paulaPct),
      reason: reason || undefined,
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
    <div className="rounded-xl border border-stone-200 bg-white p-4 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium">Proporción por sueldos (vigente)</p>
          <p className="text-stone-500">
            Jorge {initialJorge}% · Paula {initialPaula}%
          </p>
          {initialReason && <p className="mt-1 text-xs text-stone-400">{initialReason}</p>}
          <p className="mt-2 text-xs text-stone-400">
            Solo afecta a gastos nuevos. El histórico conserva su reparto.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="shrink-0 text-emerald-600 font-medium"
        >
          {open ? 'Cerrar' : 'Editar'}
        </button>
      </div>

      {open && (
        <div className="mt-4 space-y-3 border-t border-stone-100 pt-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-stone-500">Jorge %</label>
              <input
                type="number"
                step="0.01"
                value={jorgePct}
                onChange={(e) => syncPaula(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="text-xs text-stone-500">Paula %</label>
              <input
                type="number"
                step="0.01"
                value={paulaPct}
                onChange={(e) => setPaulaPct(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
              />
            </div>
          </div>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Nota (ej. ingresos julio 2026)"
            className="w-full rounded-lg border border-stone-300 px-3 py-2"
          />
          {error && <p className="text-red-600 text-xs">{error}</p>}
          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className="w-full rounded-lg bg-emerald-600 py-2 text-white font-medium disabled:opacity-50"
          >
            {loading ? 'Guardando…' : 'Guardar proporción vigente'}
          </button>
        </div>
      )}
    </div>
  );
}
