import { Link } from "react-router-dom";
import { useSoundEffects } from "./SoundEffects";
import "./CornerButtons.css";

// The corner icons share this sound. The menu footer has its own recording.
export default function BackLink(props) {
  const play = useSoundEffects();
  return <Link {...props} onClick={() => play("doorClose")} />;
}
