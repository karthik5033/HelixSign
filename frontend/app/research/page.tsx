import type { Metadata } from "next";
import ResearchJourney from "@/components/research/ResearchJourney";

export const metadata: Metadata = {
  title: "Research journey · HelixSign",
  description:
    "What broke the HelixSign DNA watermark, what fixed it, and what still defeats it — measured phase by phase, with the information the decoder held stated beside every figure.",
};

export default function ResearchPage() {
  return <ResearchJourney />;
}
