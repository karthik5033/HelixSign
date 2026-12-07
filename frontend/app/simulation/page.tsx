import type { Metadata } from "next";
import { HelixSimulation } from "@/components/simulation/HelixSimulation";

export const metadata: Metadata = {
  title: "Simulation",
  description: "Step through how HelixSign embeds an ownership signature into a gene, in 3D, with real pipeline values.",
};

export default function SimulationPage() {
  return <HelixSimulation />;
}
