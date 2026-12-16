import { useEffect, useState } from "react";
import { useSoundEffects } from "../components/SoundEffects";

const sentenceEnd = /[.!?。！？…]/;

function delayAfter(previous, next) {
  if (sentenceEnd.test(previous) && !sentenceEnd.test(next)) return 150;
  if (!previous || /[,，、;；:：—]/.test(previous)) return 80;
  return 25;
}

// Key the calling component by page or message so each line starts fresh.
export default function useTypewriter(text, ready = true) {
  const [length, setLength] = useState(0);
  const play = useSoundEffects();
  const visibleText = text.slice(0, length);
  const remaining = text.slice(length);
  const isTyping = ready && length < text.length;

  useEffect(() => {
    if (!isTyping) return;
    const [next] = text.slice(length);
    const delay = delayAfter(text[length - 1], next);
    const timer = setTimeout(() => setLength(length + next.length), delay);
    return () => clearTimeout(timer);
  }, [text, length, isTyping]);

  useEffect(() => {
    if (!isTyping || !/[\p{L}\p{N}]$/u.test(visibleText)) return;
    // Leave room for the note to finish before a punctuation pause.
    const pause = remaining.slice(0, 4).search(/\p{P}/u);
    if (pause === 0 && /[\p{L}\p{N}]{2}$/u.test(visibleText)) return;
    play("radioBeep", pause < 0 ? 0.75 + Math.random() * 0.65 : 1.45);
  }, [visibleText, remaining, isTyping, play]);

  return { visibleText, remaining, isTyping };
}
