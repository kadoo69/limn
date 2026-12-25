import s from "./By.module.css";

const NAMES = {
  prism: "Sarvam Prism",
  saaras: "Sarvam Saaras",
  bulbul: "Sarvam Bulbul",
  mayura: "Sarvam Mayura",
  "105b": "Sarvam 105B",
  documentAi: "Sarvam Document AI",
  stories: "Sarvam’s latest TTS model",
} as const;

export type SarvamModel = keyof typeof NAMES;

/** The small printed line that says which Sarvam model did this. It stands only where that model really did the work. did: "Matched", "Heard", "Read". */
export function By({ model, did }: { model: SarvamModel; did: string }) {
  return <small className={s.by} lang="en">{did} by <b>{NAMES[model]}</b></small>;
}
