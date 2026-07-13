import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export default async function OnboardingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: accounts } = await supabase
    .from('account_members')
    .select('id')
    .eq('user_id', user.id)
    .limit(1);

  if (accounts && accounts.length > 0) {
    redirect('/home');
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <h1 className="text-2xl font-bold text-stone-900">Bienvenido</h1>
      <p className="mt-2 text-stone-600">
        Tu perfil está listo. Las cuentas y relaciones se configuran durante el
        onboarding inicial o mediante invitación.
      </p>
      <form action="/api/onboarding/complete" method="post" className="mt-8">
        <button
          type="submit"
          className="w-full rounded-xl bg-emerald-600 py-3 font-semibold text-white hover:bg-emerald-700"
        >
          Ir al inicio
        </button>
      </form>
    </div>
  );
}
