export default function Home() {
  return (
    <main className="weather-atmosphere flex min-h-dvh items-center justify-center px-6">
      <div className="max-w-xl text-center">
        <p className="eyebrow text-ink-faint">Weather Referencer</p>
        <h1 className="mt-4 text-balance text-5xl font-semibold tracking-[-0.045em] sm:text-6xl">
          Dress for the sky.
        </h1>
        <p className="mt-5 text-pretty text-lg leading-8 text-ink-soft">
          Five days of weather, matched to the clothes already in your wardrobe.
        </p>
      </div>
    </main>
  );
}
