import { OnboardingGuide } from "./StoryGuide";

const steps = [
  { target: "start", title: "The Graphic Novel", text: "Continue from your latest progress, replay an unlocked chapter, or open your inventory." },
  { target: "chat", title: "The NPCs", text: "Choose a character you have met and talk with them. As the investigation progresses, your conversations can draw on what you have discovered." },
  { target: "collections", title: "The Collection", text: "Track your discoveries as you progress through the story. Each unlocked photograph marks a discovery you can revisit." },
  { target: "plots", title: "The Text Archive", text: "Find all your unlocked story text, character notes, and object records in one place. Use the library machine to read them again." },
];

export default function MainMenuGuide({ ready, canvasRef, onOpen }) {
  return <OnboardingGuide onOpen={onOpen} ready={ready} canvasRef={canvasRef} steps={steps} seenKey="mainMenuGuideSeen"
    triggerClassName="main-screen__guide" label="Main menu guide" />;
}
