import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export async function POST() {
  redirect('/home');
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  redirect('/home');
}
