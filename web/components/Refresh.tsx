"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-reads the server page on an interval, so runs appear as they happen. */
export function Refresh({ every }: { every: number }) {
  const router = useRouter();
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => router.refresh(), every);
    return () => clearInterval(id);
  }, [on, every, router]);
  return (
    <button type="button" className="tag" onClick={() => setOn((v) => !v)}>
      {on ? "● live" : "paused"}
    </button>
  );
}
