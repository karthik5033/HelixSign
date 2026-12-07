"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";

// The simulation (and three.js behind it) is fetched only once this section nears the viewport.
const HelixSimulation = dynamic(() => import("./HelixSimulation").then((m) => m.HelixSimulation), {
  ssr: false,
  loading: () => <Placeholder />,
});

function Placeholder() {
  return (
    <div
      className="flex h-[1100px] items-center justify-center rounded-2xl border border-[#e5e7eb] bg-[#fafafa] text-[14px] text-[#9ca3af] sm:h-[1150px] lg:h-[620px]"
      aria-hidden="true"
    >
      Loading the 3D simulation
    </div>
  );
}

export function LandingSimulation() {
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

  return <div ref={ref}>{visible ? <HelixSimulation variant="embedded" /> : <Placeholder />}</div>;
}
