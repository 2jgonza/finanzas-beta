export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="mx-auto max-w-lg px-4 py-12 pb-24 text-center">
      <h1 className="text-xl font-semibold text-stone-900">{title}</h1>
      <p className="mt-2 text-sm text-stone-500">Disponible en fases posteriores</p>
    </div>
  );
}
