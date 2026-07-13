import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getTransaction, getUserCategories, getUserAccounts } from '@/lib/data/transactions';
import { TransactionDetail } from '@/components/TransactionDetail';

export default async function MovementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const [transaction, categories, accounts] = await Promise.all([
    getTransaction(id, user.id),
    getUserCategories(user.id),
    getUserAccounts(user.id),
  ]);

  if (!transaction) notFound();

  const accountNames = Object.fromEntries(
    accounts.map((a) => [a.account_id, a.name]),
  );

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      <Link href="/movements" className="mb-4 inline-block text-sm text-emerald-600">
        ← Movimientos
      </Link>
      <TransactionDetail
        transaction={transaction}
        categories={categories}
        accountNames={accountNames}
      />
    </div>
  );
}
