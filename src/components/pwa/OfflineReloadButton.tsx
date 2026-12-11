"use client";

export function OfflineReloadButton() {
  return (
    <button
      type="button"
      onClick={() => window.location.reload()}
      className="w-full rounded-xl bg-gym-primary py-3 text-sm font-bold text-black transition-all hover:bg-gym-primary/90 active:scale-95 cursor-pointer"
    >
      Try Reconnecting
    </button>
  );
}
