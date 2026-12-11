export default function Loading() {
  return (
    <div className="min-h-screen bg-[#080201] text-white pt-32 sm:pt-36 lg:pt-40 pb-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
        <div className="h-6 w-44 rounded-full bg-white/10" />
        <div className="h-14 w-3/4 max-w-2xl rounded-2xl bg-white/10" />
        <div className="h-5 w-1/2 max-w-xl rounded-lg bg-white/5" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6">
          <div className="h-44 rounded-2xl border border-white/10 bg-white/[0.03]" />
          <div className="h-44 rounded-2xl border border-white/10 bg-white/[0.03]" />
          <div className="h-44 rounded-2xl border border-white/10 bg-white/[0.03]" />
        </div>
      </div>
    </div>
  );
}
