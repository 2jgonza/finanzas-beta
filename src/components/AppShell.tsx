import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

const navItems = [
  { href: '/home', label: 'Inicio', icon: '🏠' },
  { href: '/movements', label: 'Movimientos', icon: '📋' },
  { href: '/add', label: 'Añadir', icon: '➕' },
  { href: '/shared', label: 'Compartido', icon: '👥' },
  { href: '/wealth', label: 'Patrimonio', icon: '💎' },
];

export function BottomNav({ active }: { active: string }) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-stone-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-lg items-center justify-around px-2 py-2">
        {navItems.map((item) => {
          const isActive = active === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-lg px-3 py-1.5 text-xs transition ${
                isActive
                  ? 'font-semibold text-emerald-600'
                  : 'text-stone-500 hover:text-stone-700'
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export async function AppShell({
  children,
  active,
}: {
  children: React.ReactNode;
  active: string;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  return (
    <div className="min-h-screen bg-stone-50">
      {children}
      <BottomNav active={active} />
    </div>
  );
}
