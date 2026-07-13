import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getUserRelationshipsWithBalance, getSharedTransactions, getSplitRules, getRelationshipMembers, getProportionalRule } from '@/lib/data/shared';
import { getUserAccounts } from '@/lib/data/transactions';
import { SharedRelationshipView } from '@/components/SharedRelationshipView';

export default async function SharedPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const relationships = await getUserRelationshipsWithBalance(user.id);

  if (relationships.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 pb-24 text-center">
        <p className="text-stone-500">No tienes relaciones financieras activas.</p>
      </div>
    );
  }

  const relationship = relationships[0];
  const [transactions, rules, members, accounts, propRule] = await Promise.all([
    getSharedTransactions(relationship.id),
    getSplitRules(relationship.id),
    getRelationshipMembers(relationship.id),
    getUserAccounts(user.id),
    getProportionalRule(relationship.id),
  ]);

  const jorgeMember = members.find((m) => m.display_name === 'Jorge');
  const paulaMember = members.find((m) => m.display_name === 'Paula');

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      {relationships.length > 1 && (
        <div className="mb-4 flex gap-2 overflow-x-auto">
          {relationships.map((r) => (
            <span
              key={r.id}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                r.id === relationship.id ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-600'
              }`}
            >
              {r.name}
            </span>
          ))}
        </div>
      )}
      <SharedRelationshipView
        relationship={relationship}
        transactions={transactions}
        rules={rules}
        currentUserId={user.id}
        jorgeUserId={jorgeMember?.user_id ?? members[0]?.user_id ?? ''}
        paulaUserId={paulaMember?.user_id ?? members[1]?.user_id ?? ''}
        userAccounts={accounts.map((a) => ({ account_id: a.account_id, name: a.name }))}
        proportionalRule={{
          jorge: propRule?.jorge_percentage ?? 68.62,
          paula: propRule?.paula_percentage ?? 31.38,
          reason: propRule?.reason ?? null,
        }}
      />
      <div className="mt-6 text-center">
        <Link href="/add" className="text-sm font-medium text-emerald-600">
          Registrar gasto compartido →
        </Link>
      </div>
    </div>
  );
}
