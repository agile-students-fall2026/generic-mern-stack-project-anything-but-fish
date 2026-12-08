import { OnboardingGuide } from "./StoryGuide";

const steps = [
  { target: "photo", title: "The Collection", text: "Press on a picture to view the item and learn about it." },
];

export default function CollectionsGuide({ ready, canvasRef }) {
  return <OnboardingGuide ready={ready} canvasRef={canvasRef} steps={steps} seenKey="collectionsGuideSeen"
    triggerClassName="collections__guide" label="Collections guide" />;
}

