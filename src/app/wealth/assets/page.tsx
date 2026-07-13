import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getUserAssetsWithSummary } from '@/lib/data/wealth';
import Link from 'next/link';
import { formatAssetType } from '@/lib/finance/wealth';

export default async function AssetsIndexPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect('/login');

  const assets = await getUserAssetsWithSummary(user.id);
  const rsu = assets.find((a) => a.asset_type === 'rsu');

  if (rsu) redirect(`/wealth/assets/${rsu.id}`);

  return (
    <div className="mx-auto max-w-lg px-4 py-6 pb-24">
      <Link href="/wealth" className="text-sm text-indigo-600">
        ← Patrimonio
      </Link>
      <h1 className="mt-2 text-xl font-semibold">Activos</h1>
      <div className="mt-4 space-y-2">
        {assets.map((a) => (
          <Link
            key={a.id}
            href={`/wealth/assets/${a.id}`}
            className="block rounded-xl border border-stone-200 bg-white p-4"
          >
            <p className="font-medium">{a.name}</p>
            <p className="text-xs text-stone-500">{formatAssetType(a.asset_type)}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
