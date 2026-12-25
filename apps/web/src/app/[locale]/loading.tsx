export default function LocaleLoading() {
  return (
    <div
      className="mx-auto min-h-[70dvh] w-full max-w-academy bg-portal-bg px-4 py-10 sm:px-6 lg:px-8"
      role="status"
      aria-busy="true"
      aria-label="Loading"
    >
      <div className="space-y-8 animate-pulse">
        <div className="rounded-card border border-portal-border bg-portal-card p-6 sm:p-8 space-y-3">
          <div className="h-3.5 w-28 rounded bg-portal-elevated" />
          <div className="h-8 w-3/4 max-w-md rounded bg-portal-elevated" />
          <div className="h-4 w-full max-w-2xl rounded bg-portal-elevated" />
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="overflow-hidden rounded-card border border-portal-border bg-portal-card"
            >
              <div className="h-32 border-b border-portal-border bg-portal-elevated/70" />
              <div className="p-5 space-y-3">
                <div className="h-5 w-4/5 rounded bg-portal-elevated" />
                <div className="h-3.5 w-full rounded bg-portal-elevated" />
                <div className="h-3.5 w-2/3 rounded bg-portal-elevated" />
                <div className="pt-3">
                  <div className="h-9 w-full rounded-cta bg-portal-elevated" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
