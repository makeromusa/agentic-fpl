import React from "react";

function SkeletonBlock({ className }: { className?: string }) {
  return <div className={`skeleton ${className ?? ""}`} />;
}

export function SkeletonStatsBar() {
  return (
    <div
      className="border-b px-4 lg:px-8 py-3"
      style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="w-9 h-9 rounded-full" />
          <div className="flex flex-col gap-1.5">
            <SkeletonBlock className="w-28 h-3" />
            <SkeletonBlock className="w-20 h-2.5" />
          </div>
        </div>
        <div className="flex items-center gap-3 ml-auto">
          {["w-20", "w-16", "w-24", "w-18"].map((widthClass, i) => (
            <SkeletonBlock key={i} className={`${widthClass} h-7 rounded-full`} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function SkeletonMainContent() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-7 flex flex-col gap-4">
        <div className="card p-4 space-y-3">
          <SkeletonBlock className="w-32 h-4 mb-4" />
          <div className="flex justify-center">
            <SkeletonBlock className="w-full h-64 rounded-xl" />
          </div>
          <div className="grid grid-cols-4 gap-2 mt-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonBlock key={i} className="h-16 rounded-lg" />
            ))}
          </div>
        </div>
        <div className="card p-4">
          <div className="flex items-center justify-between">
            <div className="flex flex-col gap-2">
              <SkeletonBlock className="w-36 h-3.5" />
              <SkeletonBlock className="w-48 h-2.5" />
            </div>
            <div className="flex gap-4">
              <SkeletonBlock className="w-12 h-8" />
              <SkeletonBlock className="w-12 h-8" />
            </div>
          </div>
        </div>
      </div>
      <div className="lg:col-span-5">
        <div className="card p-4 space-y-3">
          <SkeletonBlock className="w-28 h-4 mb-2" />
          {Array.from({ length: 6 }).map((_, i) => (
            <SkeletonBlock key={i} className={`h-3 ${i % 2 === 0 ? "w-full" : "w-4/5"}`} />
          ))}
          <SkeletonBlock className="h-10 rounded-lg mt-4" />
        </div>
      </div>
    </div>
  );
}
