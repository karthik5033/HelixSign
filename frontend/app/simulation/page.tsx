import type { Metadata } from "next";
import { CombinedSimulation } from "@/components/simulation/CombinedSimulation";

export const metadata: Metadata = {
  title: "Simulation",
  description: "Step through how HelixSign embeds an ownership signature into a gene and how arbitrary files become natural DNA, in 3D.",
};

export default function SimulationPage() {
  return <CombinedSimulation />;
}
