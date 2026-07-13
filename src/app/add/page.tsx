import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  ensureCategories,
  getUserAccounts,
  getUserCategories,
  getUserAssets,
  getReceivableAssets,
} from '@/lib/data/transactions';
import { getRelationshipMembers, getProportionalRule } from '@/lib/data/shared';
import { AddTransactionForm } from '@/components/AddTransactionForm';

export default async function AddPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  await ensureCategories(user.id);

  const [accounts, categories, assets, receivables] = await Promise.all([
    getUserAccounts(user.id),
    getUserCategories(user.id),
    getUserAssets(user.id),
    getReceivableAssets(user.id),
  ]);

  const { data: memberships } = await supabase
    .from('relationship_members')
    .select('relationship_id, financial_relationships(id, name)')
    .eq('user_id', user.id)
    .eq('status', 'active');

  const relationships = await Promise.all(
    (memberships ?? []).map(async (m) => {
      const rel = m.financial_relationships as { id: string; name: string } | { id: string; name: string }[] | null;
      const relationship = Array.isArray(rel) ? rel[0] : rel;
      if (!relationship) return null;
      const members = await getRelationshipMembers(relationship.id);
      return { id: relationship.id, name: relationship.name, members };
    }),
  );

  const relId = (memberships ?? [])[0]?.relationship_id;
  const propRule = relId ? await getProportionalRule(relId) : null;

  if (accounts.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 pb-24 text-center">
        <p className="text-stone-500">Necesitas al menos una cuenta para registrar movimientos.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      <h1 className="mb-6 text-xl font-semibold text-stone-900">Añadir movimiento</h1>
      <AddTransactionForm
        accounts={accounts}
        categories={categories}
        assets={assets}
        receivables={receivables}
        relationships={relationships.filter(Boolean) as { id: string; name: string; members: { user_id: string; display_name: string }[] }[]}
        currentUserId={user.id}
        proportionalRule={{
          jorge: propRule?.jorge_percentage ?? 68.62,
          paula: propRule?.paula_percentage ?? 31.38,
        }}
      />
    </div>
  );
}
