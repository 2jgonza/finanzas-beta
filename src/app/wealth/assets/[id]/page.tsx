import { redirect, notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getAssetDetail } from '@/lib/data/wealth';
import { AssetDetailView } from '@/components/AssetDetailView';

interface AssetPageProps {
  params: Promise<{ id: string }>;
}

export default async function AssetDetailPage({ params }: AssetPageProps) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const asset = await getAssetDetail(user.id, id);
  if (!asset) notFound();

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      <AssetDetailView asset={asset} />
    </div>
  );
}
