import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getMonthlySavings } from '@/lib/data/transactions';
import { getUserRelationshipsWithBalance } from '@/lib/data/shared';
import { getHomeSummary } from '@/lib/data/home';
import { formatMonthYear, getCurrentMonthYear, getPreviousMonthYear } from '@/lib/finance/savings';
import { HomeDashboard } from '@/components/HomeDashboard';

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .single();

  const current = getCurrentMonthYear();
  const previous = getPreviousMonthYear();

  const [summary, relationships, currentSavings, previousSavings] = await Promise.all([
    getHomeSummary(user.id),
    getUserRelationshipsWithBalance(user.id),
    getMonthlySavings(user.id, current.year, current.month),
    getMonthlySavings(user.id, previous.year, previous.month),
  ]);

  const monthLabel = formatMonthYear(new Date(current.year, current.month - 1, 1));

  return (
    <HomeDashboard
      displayName={profile?.display_name ?? 'Usuario'}
      summary={summary}
      relationships={relationships}
      monthLabel={monthLabel}
      currentSavings={currentSavings}
      previousSavings={previousSavings.savings}
    />
  );
}
