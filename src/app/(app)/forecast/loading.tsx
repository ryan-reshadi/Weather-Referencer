export default function ForecastLoading() {
  return (
    <div className="fade-up" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading the five-day forecast.</span>

      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-3">
          <div className="h-3 w-28 rounded-full bg-paper-deep" />
          <div className="h-10 w-72 max-w-full rounded-full bg-paper-deep" />
          <div className="h-4 w-56 max-w-full rounded-full bg-paper-deep/70" />
        </div>
        <div className="h-9 w-24 rounded-full border border-line bg-paper-raised" />
      </div>

      <div className="mt-6 grid grid-cols-5 gap-1.5 sm:gap-2.5">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="rounded-2xl border border-line bg-paper-raised px-2 py-3 sm:px-3 sm:py-4"
          >
            <div className="mx-auto h-2 w-10 rounded-full bg-paper-deep" />
            <div className="mx-auto mt-2 h-2 w-12 rounded-full bg-paper-deep/70" />
            <div className="mx-auto my-3 size-7 rounded-full bg-paper-deep sm:size-8" />
            <div className="mx-auto h-3 w-8 rounded-full bg-paper-deep" />
            <div className="mx-auto mt-1.5 h-2 w-6 rounded-full bg-paper-deep/70" />
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.18fr_0.82fr]">
        <div className="surface h-72 p-5 sm:h-80 sm:p-7">
          <div className="h-3 w-32 rounded-full bg-paper-deep" />
          <div className="mt-3 h-7 w-40 rounded-full bg-paper-deep" />
          <div className="mt-8 flex items-end gap-4">
            <div className="size-16 rounded-full bg-paper-deep" />
            <div className="h-16 w-32 rounded-full bg-paper-deep" />
          </div>
          <div className="mt-8 h-20 rounded-2xl border border-line bg-paper" />
        </div>
        <div className="surface-flat h-72 p-5 sm:h-80 sm:p-7">
          <div className="h-3 w-24 rounded-full bg-paper-deep" />
          <div className="mt-5 h-8 w-full rounded-full bg-paper-deep" />
          <div className="mt-3 h-8 w-4/5 rounded-full bg-paper-deep/70" />
          <div className="mt-6 h-4 w-2/3 rounded-full bg-paper-deep/70" />
        </div>
      </div>

      <div className="mt-10">
        <div className="h-3 w-24 rounded-full bg-paper-deep" />
        <div className="mt-3 h-8 w-64 max-w-full rounded-full bg-paper-deep" />
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="surface-flat h-64 p-5"
              aria-hidden="true"
            >
              <div className="h-6 w-24 rounded-full bg-paper-deep" />
              <div className="mt-5 h-12 rounded-xl bg-paper-deep/70" />
              <div className="mt-2 h-12 rounded-xl bg-paper-deep/70" />
              <div className="mt-2 h-12 rounded-xl bg-paper-deep/70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
