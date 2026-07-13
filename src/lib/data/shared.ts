import { createClient } from '@/lib/supabase/server';
import type {
  RelationshipWithBalance,
  SharedTransactionWithDetails,
  SplitRule,
  RelationshipMemberInfo,
} from '@/lib/types/shared';

export async function getRelationshipMembers(
  relationshipId: string,
): Promise<RelationshipMemberInfo[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_relationship_member_ids', {
    p_relationship_id: relationshipId,
  });
  return (data ?? []).map((m: { user_id: string; display_name: string }) => ({
    user_id: m.user_id,
    display_name: m.display_name,
  }));
}

export async function getRelationshipBalance(
  relationshipId: string,
  userId: string,
): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_relationship_balance', {
    p_relationship_id: relationshipId,
    p_viewer_user_id: userId,
  });
  if (error) return 0;
  return Number(data ?? 0);
}

export async function getUserRelationshipsWithBalance(
  userId: string,
): Promise<RelationshipWithBalance[]> {
  const supabase = await createClient();

  const { data: memberships } = await supabase
    .from('relationship_members')
    .select('relationship_id, financial_relationships(id, name)')
    .eq('user_id', userId)
    .eq('status', 'active');

  if (!memberships?.length) return [];

  const results: RelationshipWithBalance[] = [];

  for (const m of memberships) {
    const rel = m.financial_relationships as { id: string; name: string } | { id: string; name: string }[] | null;
    const relationship = Array.isArray(rel) ? rel[0] : rel;
    if (!relationship) continue;

    const members = await getRelationshipMembers(relationship.id);
    const other = members.find((mb) => mb.user_id !== userId);
    const balance = await getRelationshipBalance(relationship.id, userId);

    results.push({
      id: relationship.id,
      name: relationship.name,
      balance,
      other_member_name: other?.display_name ?? 'Otro',
    });
  }

  return results;
}

export async function getSharedTransactions(
  relationshipId: string,
): Promise<SharedTransactionWithDetails[]> {
  const supabase = await createClient();

  const { data } = await supabase
    .from('shared_transactions')
    .select(`
      *,
      transaction:transactions(id, description, occurred_at, status),
      allocations:shared_transaction_allocations(*)
    `)
    .eq('relationship_id', relationshipId)
    .order('created_at', { ascending: false });

  if (!data) return [];

  const memberIds = [...new Set(data.map((st) => st.paid_by_user_id))];
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, display_name')
    .in('id', memberIds);

  const nameMap = new Map(profiles?.map((p) => [p.id, p.display_name]) ?? []);

  return data
    .filter((st) => {
      const tx = Array.isArray(st.transaction) ? st.transaction[0] : st.transaction;
      return tx?.status === 'active';
    })
    .map((st) => ({
      ...st,
      total_amount: Number(st.total_amount),
      rule_snapshot: st.rule_snapshot as SharedTransactionWithDetails['rule_snapshot'],
      transaction: Array.isArray(st.transaction) ? st.transaction[0] : st.transaction,
      allocations: st.allocations ?? [],
      paid_by_name: nameMap.get(st.paid_by_user_id) ?? 'Usuario',
    }));
}

export async function getProportionalRule(
  relationshipId: string,
): Promise<{ jorge_percentage: number; paula_percentage: number; income_snapshot: Record<string, unknown> | null; reason: string | null } | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc('get_proportional_rule', {
    p_relationship_id: relationshipId,
  });
  if (!data?.[0]) return null;
  return {
    jorge_percentage: Number(data[0].jorge_percentage),
    paula_percentage: Number(data[0].paula_percentage),
    income_snapshot: data[0].income_snapshot,
    reason: data[0].reason,
  };
}

export async function getSplitRules(relationshipId: string): Promise<SplitRule[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('split_rules')
    .select('*')
    .eq('relationship_id', relationshipId)
    .order('created_at', { ascending: false });
  return data ?? [];
}

