"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

// three.js and the encoder load only once this section nears the viewport.
const Sim = dynamic(() => import("./NaturalDnaSimulation").then((m) => m.NaturalDnaSimulation), {
  ssr: false,
  loading: () => <Placeholder />,
});

function Placeholder() {
  return (
    <div
      className="flex h-[1100px] items-center justify-center rounded-2xl border border-[#e5e7eb] bg-[#fafafa] text-[14px] text-[#9ca3af] lg:h-[700px]"
      aria-hidden="true"
    >
      Loading the 3D simulation
    </div>
  );
}

export function LandingDnaSimulation() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return <div ref={ref}>{visible ? <Sim embedded /> : <Placeholder />}</div>;
}
