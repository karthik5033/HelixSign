import type { Metadata } from "next";
import { NaturalDnaSimulation } from "@/components/dna-simulation/NaturalDnaSimulation";

export const metadata: Metadata = {
  title: "File to DNA",
  description: "Watch any file become a double helix whose GC content, CpG depletion and k-mer statistics match a real genome, in 3D.",
};

export default function DnaSimulationPage() {
  return <NaturalDnaSimulation />;
}
