import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getTransactions } from '@/lib/data/transactions';
import { TransactionList } from '@/components/TransactionList';

export default async function MovementsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const transactions = await getTransactions(user.id);

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      <h1 className="mb-6 text-xl font-semibold text-stone-900">Movimientos</h1>
      <TransactionList transactions={transactions} />
    </div>
  );
}
