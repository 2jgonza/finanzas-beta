import type { SupabaseClient } from '@supabase/supabase-js';

const JORGE_LIQUIDITY_GOAL = 25000;

export async function seedCommitments(
  supabase: SupabaseClient,
  jorgeId: string,
  relationshipId: string,
) {
  const { data: existing } = await supabase
    .from('commitments')
    .select('id')
    .eq('user_id', jorgeId)
    .eq('name', 'Alquiler')
    .limit(1);

  if (existing?.length) {
    console.log('  Commitments already seeded');
    return;
  }

  const nextMonth = new Date();
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  nextMonth.setDate(1);
  const dueStr = nextMonth.toISOString().split('T')[0];

  await supabase.from('commitments').insert([
    {
      user_id: jorgeId,
      name: 'Alquiler',
      amount: 1150,
      frequency: 'monthly',
      next_due_date: dueStr,
      status: 'active',
      is_variable: false,
    },
    {
      relationship_id: relationshipId,
      name: 'Fibra compartida',
      amount: 10,
      frequency: 'monthly',
      next_due_date: dueStr,
      status: 'active',
      is_variable: false,
      notes: 'Compartido con Paula',
    },
    {
      user_id: jorgeId,
      name: 'Línea móvil Jorge',
      amount: 8,
      frequency: 'monthly',
      next_due_date: dueStr,
      status: 'active',
      is_variable: false,
    },
    {
      user_id: jorgeId,
      name: 'Luz',
      amount: null,
      frequency: 'monthly',
      next_due_date: dueStr,
      status: 'active',
      is_variable: true,
      notes: 'Importe variable',
    },
    {
      user_id: jorgeId,
      name: 'Agua',
      amount: null,
      frequency: 'monthly',
      next_due_date: dueStr,
      status: 'active',
      is_variable: true,
      notes: 'Importe variable',
    },
    {
      user_id: jorgeId,
      name: 'Seguro coche',
      amount: null,
      frequency: 'yearly',
      next_due_date: null,
      status: 'active',
      is_variable: true,
      notes: 'Pendiente de configurar importe y fecha',
    },
    {
      user_id: jorgeId,
      name: 'ChatGPT',
      amount: null,
      frequency: 'monthly',
      next_due_date: null,
      status: 'active',
      is_variable: true,
      notes: 'Pendiente de actualizar importe',
    },
  ]);

  const { data: goal } = await supabase
    .from('goals')
    .insert({
      name: 'Liquidez / inversión disponible',
      target_amount: JORGE_LIQUIDITY_GOAL,
      target_type: 'liquidity',
      created_by: jorgeId,
      is_shared: false,
    })
    .select('id')
    .single();

  if (goal) {
    await supabase.from('goal_members').insert({
      goal_id: goal.id,
      user_id: jorgeId,
      contribution_target: JORGE_LIQUIDITY_GOAL,
    });
  }

  console.log('  Commitments and liquidity goal seeded');
}
