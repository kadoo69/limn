import { useCallback, useEffect, useRef, useState } from "react";
import { api, explainError } from "@/lib/client/api";
import { MicError, VoiceCapture } from "@/lib/client/recorder";
import { wordsFor } from "@/lib/client/words";
import type { Lang } from "@/lib/types";

const { mic, noWords, silent } = wordsFor("en-IN");

/** A few words said out loud and written down, with the transcription the whole app uses. The sound itself is kept nowhere. */
export function useSaying(language: Lang, onSaid: (text: string) => void) {
  const [phase, setPhase] = useState<"still" | "listening" | "hearing">("still");
  const [notice, setNotice] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const ring = useRef<HTMLElement>(null);
  const capture = useRef<VoiceCapture | null>(null);
  const calls = useRef(new AbortController());
  const said = useRef(onSaid);
  useEffect(() => { said.current = onSaid; });

  useEffect(() => {
    const own = (calls.current = new AbortController());
    void api.health().then((health) => !own.signal.aborted && setLive(health.live), () => {});
    return () => {
      own.abort();
      capture.current?.cancel();
      capture.current = null;
      setPhase("still");
    };
  }, []);

  const start = useCallback(async () => {
    if (capture.current) return;
    const { signal } = calls.current;
    const grow = (level: number) => { if (ring.current) ring.current.style.scale = String(1 + 0.4 * level); };
    const own: VoiceCapture = new VoiceCapture({
      onVolume: grow,
      onPiece: () => {},
      onStop: async (clips, reason) => {
        capture.current = null;
        grow(0);
        if (signal.aborted) return;
        if (reason === "silent" || clips.length === 0) { setPhase("still"); return setNotice(silent); }
        setPhase("hearing");
        try {
          const heard = await Promise.all(clips.map((clip) => api.transcribe(clip, language, signal)));
          if (signal.aborted) return;
          const text = heard.map((h) => h.transcript.trim()).filter(Boolean).join(" ");
          if (text) said.current(text); else setNotice(noWords);
        } catch (error) {
          if (!signal.aborted) setNotice(explainError(error));
        }
        if (!signal.aborted) setPhase("still");
      },
    }, false);
    capture.current = own;
    setNotice(null);
    setPhase("listening");
    try {
      await own.start();
    } catch (error) {
      if (capture.current !== own) return;
      capture.current = null;
      setPhase("still");
      setNotice(mic[error instanceof MicError ? error.kind : "unsupported"]);
    }
  }, [language]);

  return { phase, notice, live, ring, start: () => void start(), stop: () => void capture.current?.stop() };
}
