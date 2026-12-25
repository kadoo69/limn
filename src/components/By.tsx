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

/** The same verbs for a page in Hindi: "Sarvam Bulbul ने पढ़ा". */
const HINDI: Record<string, string> = { Read: "पढ़ा", Heard: "सुना", Weighed: "परखा", Translated: "अनुवाद किया", Answered: "जवाब दिया" };

/** The small printed line that says which Sarvam model did this. It stands only where that model really did the work. did: "Matched", "Heard", "Read". on: given where the line comes and goes, and then its place is kept. */
export function By({ model, did, lang = "en", on }: { model: SarvamModel; did: string; lang?: "en" | "hi"; on?: boolean }) {
  const name = <b lang="en">{NAMES[model]}</b>;
  if (lang === "hi" && HINDI[did]) return <small className={s.by} lang="hi" data-on={on}>{name} ने {HINDI[did]}</small>;
  return <small className={s.by} lang="en" data-on={on}>{did} by {name}</small>;
}
