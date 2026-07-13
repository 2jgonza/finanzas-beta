import { createClient } from '@/lib/supabase/server';
import { parseHomeSummary } from '@/lib/types/home';
import type { HomeSummary } from '@/lib/types/home';

export async function getHomeSummary(userId: string): Promise<HomeSummary> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_home_summary', { p_user_id: userId });
  if (error || !data) {
    return parseHomeSummary({});
  }
  return parseHomeSummary(data as Record<string, unknown>);
}
