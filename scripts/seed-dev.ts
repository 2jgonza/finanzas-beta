/**
 * Development seed script — creates Jorge & Paula users with accounts and relationship.
 * Run: npm run seed:dev
 *
 * Requires Supabase local running with service role key.
 */

import { config } from 'dotenv';
config({ path: '.env.local' });

import { createClient } from '@supabase/supabase-js';
import { JORGE_ACCOUNTS_SEED } from '../src/lib/finance/accounts';
import { seedSharedLedger } from './seed-shared-ledger';
import { seedWealth } from './seed-wealth';
import { seedCommitments } from './seed-commitments';

const SUPABASE_URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const JORGE_EMAIL = 'jorgekranjcar@gmail.com';
const PAULA_EMAIL = 'paula.buleo.iranzo@gmail.com';
const DEV_PASSWORD = process.env.DEV_SEED_PASSWORD ?? 'FinanzasBeta2026!';

if (!SERVICE_ROLE_KEY) {
  console.error('SUPABASE_SERVICE_ROLE_KEY is required');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function getOrCreateUser(email: string, displayName: string) {
  const { data: list } = await supabase.auth.admin.listUsers();
  const existing = list?.users?.find((u) => u.email === email);

  if (existing) {
    console.log(`  User exists: ${email} (${existing.id})`);
    return existing.id;
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: DEV_PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });

  if (error) throw new Error(`Failed to create ${email}: ${error.message}`);
  console.log(`  Created user: ${email} (${data.user.id})`);
  return data.user.id;
}

async function seed() {
  console.log('🌱 Seeding finanzas-beta Phase 1...\n');

  const openingDate = new Date().toISOString().split('T')[0];

  // 1. Users
  console.log('1. Creating users...');
  const jorgeId = await getOrCreateUser(JORGE_EMAIL, 'Jorge');
  const paulaId = await getOrCreateUser(PAULA_EMAIL, 'Paula');

  // Wait for profile triggers
  await new Promise((r) => setTimeout(r, 500));

  // 2. Relationship
  console.log('\n2. Creating relationship...');
  const { data: existingRel } = await supabase
    .from('relationship_members')
    .select('relationship_id, financial_relationships(name)')
    .eq('user_id', jorgeId)
    .limit(1);

  let relationshipId: string;

  if (existingRel && existingRel.length > 0) {
    relationshipId = existingRel[0].relationship_id;
    console.log(`  Relationship exists: ${relationshipId}`);
  } else {
    const { data: rel, error: relError } = await supabase
      .from('financial_relationships')
      .insert({
        name: 'Jorge – Paula',
        relationship_type: 'couple',
        currency: 'EUR',
        status: 'active',
      })
      .select('id')
      .single();

    if (relError) throw relError;
    relationshipId = rel.id;

    await supabase.from('relationship_members').insert([
      { relationship_id: relationshipId, user_id: jorgeId, role: 'member', status: 'active' },
      { relationship_id: relationshipId, user_id: paulaId, role: 'member', status: 'active' },
    ]);

    await supabase.from('relationship_invitations').insert({
      relationship_id: relationshipId,
      invited_email: PAULA_EMAIL,
      invited_by: jorgeId,
      status: 'accepted',
      responded_at: new Date().toISOString(),
    });

    console.log(`  Created relationship: ${relationshipId}`);
  }

  // Ensure Paula is member
  await supabase.from('relationship_members').upsert(
    { relationship_id: relationshipId, user_id: paulaId, role: 'member', status: 'active' },
    { onConflict: 'relationship_id,user_id' },
  );

  // 3. Jorge accounts
  console.log('\n3. Creating Jorge accounts...');
  const accountIds: Record<string, string> = {};

  for (const acc of JORGE_ACCOUNTS_SEED) {
    const { data: existing } = await supabase
      .from('accounts')
      .select('id')
      .eq('created_by', jorgeId)
      .eq('name', acc.name)
      .maybeSingle();

    let accountId: string;

    if (existing) {
      accountId = existing.id;
      console.log(`  Account exists: ${acc.name}`);
    } else {
      const { data: newAcc, error } = await supabase
        .from('accounts')
        .insert({
          name: acc.name,
          account_type: acc.accountType,
          is_shared: acc.isShared,
          created_by: jorgeId,
        })
        .select('id')
        .single();

      if (error) throw error;
      accountId = newAcc.id;

      await supabase.from('account_members').insert({
        account_id: accountId,
        user_id: jorgeId,
        access_role: 'owner',
        ownership_percentage: 100,
        contribution_percentage: 100,
        can_view: true,
        can_transact: true,
      });

      console.log(`  Created account: ${acc.name}`);
    }

    accountIds[acc.name] = accountId;

    await supabase.from('opening_balances').upsert(
      {
        account_id: accountId,
        amount: acc.amount,
        as_of_date: openingDate,
        note: 'Opening balance seed',
      },
      { onConflict: 'account_id' },
    );
  }

  // 4. Add Paula to joint account
  console.log('\n4. Adding Paula to joint account...');
  const jointAccountId = accountIds['Revolut conjunta'];

  await supabase.from('account_members').upsert(
    {
      account_id: jointAccountId,
      user_id: paulaId,
      access_role: 'member',
      ownership_percentage: 0,
      contribution_percentage: 0,
      can_view: true,
      can_transact: true,
    },
    { onConflict: 'account_id,user_id' },
  );

  console.log('  Paula added to Revolut conjunta (0% ownership, operational access)');

  // 5. Categories for both users
  console.log('\n5. Seeding categories...');
  for (const userId of [jorgeId, paulaId]) {
    await supabase.from('categories').upsert(
      [
        { user_id: userId, name: 'Nómina', category_type: 'income', icon: '💰' },
        { user_id: userId, name: 'Bonus', category_type: 'income', icon: '🎁' },
        { user_id: userId, name: 'Intereses', category_type: 'income', icon: '📈' },
        { user_id: userId, name: 'Otros ingresos', category_type: 'income', icon: '💵' },
        { user_id: userId, name: 'Alimentación', category_type: 'expense', icon: '🛒' },
        { user_id: userId, name: 'Hogar', category_type: 'expense', icon: '🏠' },
        { user_id: userId, name: 'Ocio', category_type: 'expense', icon: '🎭' },
        { user_id: userId, name: 'Transporte', category_type: 'expense', icon: '🚗' },
        { user_id: userId, name: 'Salud', category_type: 'expense', icon: '💊' },
        { user_id: userId, name: 'Comisiones', category_type: 'expense', icon: '💳' },
        { user_id: userId, name: 'Otros gastos', category_type: 'expense', icon: '📦' },
      ],
      { onConflict: 'user_id,name,category_type', ignoreDuplicates: true },
    );
  }
  console.log('  Categories created for Jorge and Paula');

  // 6. Amazon receivable (pending reimbursement)
  console.log('\n6. Creating Amazon receivable...');
  const { data: existingReceivable } = await supabase
    .from('assets')
    .select('id')
    .eq('user_id', jorgeId)
    .eq('name', 'Crédito Amazon')
    .maybeSingle();

  let receivableId: string;
  if (existingReceivable) {
    receivableId = existingReceivable.id;
    console.log('  Receivable exists');
  } else {
    const { data: asset, error: assetError } = await supabase
      .from('assets')
      .insert({
        user_id: jorgeId,
        asset_type: 'receivable',
        name: 'Crédito Amazon',
        currency: 'EUR',
        metadata: { concept: 'hotel, tren, comida, gastos viaje laboral' },
      })
      .select('id')
      .single();
    if (assetError) throw assetError;
    receivableId = asset.id;

    const { data: adjTx, error: txError } = await supabase
      .from('transactions')
      .insert({
        user_id: jorgeId,
        type: 'adjustment',
        occurred_at: new Date().toISOString(),
        description: 'Reembolso Amazon pendiente',
        status: 'active',
        metadata: { source: 'seed', pending: true },
      })
      .select('id')
      .single();
    if (txError) throw txError;

    await supabase.from('transaction_legs').insert({
      transaction_id: adjTx.id,
      asset_id: receivableId,
      leg_type: 'debit',
      amount: 664.11,
    });
    console.log('  Crédito Amazon: 664,11 € pendiente');
  }

  // 7. BTC asset for Jorge (for investment tests)
  const { data: existingBtc } = await supabase
    .from('assets')
    .select('id')
    .eq('user_id', jorgeId)
    .eq('name', 'BTC Revolut')
    .maybeSingle();

  if (!existingBtc) {
    await supabase.from('assets').insert({
      user_id: jorgeId,
      asset_type: 'btc',
      name: 'BTC Revolut',
      currency: 'EUR',
      metadata: {},
    });
    console.log('  BTC Revolut asset created');
  }

  // 8. Verify totals
  console.log('\n8. Verification...');
  const { data: memberships } = await supabase
    .from('account_members')
    .select('account_id, ownership_percentage')
    .eq('user_id', jorgeId);

  const jorgeAccountIds = memberships!.map((m) => m.account_id);
  const ownershipMap = new Map(
    memberships!.map((m) => [m.account_id, Number(m.ownership_percentage)]),
  );

  const { data: balances } = await supabase
    .from('opening_balances')
    .select('account_id, amount')
    .in('account_id', jorgeAccountIds);

  const total = (balances ?? []).reduce(
    (sum, b) => sum + Number(b.amount) * ((ownershipMap.get(b.account_id) ?? 0) / 100),
    0,
  );

  console.log(`  Jorge total ownership: ${total.toFixed(2)} € (expected: 15249.62 €)`);

  const { data: paulaAccounts } = await supabase
    .from('account_members')
    .select('accounts(name)')
    .eq('user_id', paulaId);

  console.log(
    `  Paula visible accounts: ${(paulaAccounts ?? [])
      .map((a) => {
        const accounts = a.accounts as { name: string } | { name: string }[] | null;
        if (Array.isArray(accounts)) return accounts[0]?.name;
        return accounts?.name;
      })
      .filter(Boolean)
      .join(', ')}`,
  );

  console.log('\n✅ Seed complete!');
  console.log(`\nCredentials (dev only):`);
  console.log(`  Jorge: ${JORGE_EMAIL} / ${DEV_PASSWORD}`);
  console.log(`  Paula: ${PAULA_EMAIL} / ${DEV_PASSWORD}`);
  console.log(`  Opening balance date: ${openingDate}`);

  // 9. Shared historical ledger
  console.log('\n9. Seeding shared ledger...');
  await seedSharedLedger(supabase, {
    relationshipId,
    jorgeId,
    paulaId,
    jorgeAccountId: accountIds['Revolut personal'],
    paulaAccountId: accountIds['Revolut conjunta'],
  });

  const { data: balanceRows } = await supabase
    .from('shared_transaction_allocations')
    .select('amount, user_id, shared_transactions!inner(paid_by_user_id, relationship_id)')
    .eq('shared_transactions.relationship_id', relationshipId);

  let computed = 0;
  for (const row of balanceRows ?? []) {
    const st = row.shared_transactions as { paid_by_user_id: string };
    if (st.paid_by_user_id === jorgeId && row.user_id === paulaId) {
      computed += Number(row.amount);
    } else if (st.paid_by_user_id === paulaId && row.user_id === jorgeId) {
      computed -= Number(row.amount);
    }
  }
  console.log(`  Balance Jorge view (computed): ${computed.toFixed(2)} € (expected: 188.29 €)`);

  // 10. Wealth / patrimonio assets
  console.log('\n10. Seeding wealth assets...');
  await seedWealth(supabase, jorgeId);

  const { data: nw } = await supabase.rpc('get_net_worth', { p_user_id: jorgeId });
  if (nw) {
    console.log(`  Patrimonio actual: ${Number(nw.current_total).toFixed(2)} €`);
    console.log(`  RSU disponibles: ${Number(nw.rsu_available).toFixed(2)} € (expected: 3868.70)`);
    console.log(`  RSU proyectado: ${Number(nw.rsu_projected).toFixed(2)} € (expected: 30304.81)`);
    console.log(`  Patrimonio proyectado: ${Number(nw.projected_total).toFixed(2)} €`);
  }

  // 11. Commitments & goals
  console.log('\n11. Seeding commitments...');
  await seedCommitments(supabase, jorgeId, relationshipId);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
