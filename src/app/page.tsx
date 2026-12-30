export default function HomePage() {
  return (
    <main className="min-h-dvh flex items-center justify-center p-6">
      <div className="max-w-lg w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight">PathForge</h1>
        <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">
          Core Simulation Engine &amp; Pathfinding Foundation (v0.1.0)
        </p>
      </div>
    </main>
  );
}
