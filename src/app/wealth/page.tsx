import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getNetWorth } from '@/lib/data/wealth';
import { WealthSummary } from '@/components/WealthSummary';
import { AssetList } from '@/components/AssetList';

export default async function WealthPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const netWorth = await getNetWorth(user.id);

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      <h1 className="mb-6 text-xl font-semibold text-stone-900">Patrimonio</h1>
      <WealthSummary netWorth={netWorth} />
      <div className="mt-6">
        <AssetList items={netWorth.line_items} excluded={netWorth.excluded_items} />
      </div>
    </div>
  );
}
