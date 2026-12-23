"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { addChapter, MAX_CHARS, problemWith, type AddKind, type AddStep } from "@/lib/client/addChapter";
import { api, ApiError, explainError } from "@/lib/client/api";
import { LANG_NAMES, LANGS } from "@/lib/client/levels";
import { readShelf, type ShelfEntry } from "@/lib/client/storage";
import type { Lang } from "@/lib/types";

const KINDS: { kind: AddKind; label: string }[] = [
  { kind: "pdf", label: "PDF" },
  { kind: "photo", label: "Photo" },
  { kind: "text", label: "Paste" },
];

function progress(step: AddStep): { words: string; share: number | null } {
  if (step.step === "uploading") return { words: `Uploading, ${Math.round(step.share * 100)}%`, share: step.share };
  if (step.step === "mapping") return { words: "Drawing the map of ideas. This can take a minute.", share: null };
  if (step.total === 0) return { words: "Reading the pages", share: null };
  return { words: `Reading page ${Math.min(step.done + 1, step.total)} of ${step.total}`, share: step.done / step.total };
}

export function AddChapter() {
  const router = useRouter();
  const [kind, setKind] = useState<AddKind>("pdf");
  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState<Lang>("en-IN");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [live, setLive] = useState<boolean | null>(null);
  const [shelf, setShelf] = useState<ShelfEntry[]>([]);
  const [step, setStep] = useState<AddStep | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const work = useRef<AbortController | null>(null);

  useEffect(() => {
    let here = true;
    void api.health().then((h) => h.live, () => false).then((on) => {
      if (!here) return;
      setLive(on);
      setShelf(readShelf());
    });
    return () => {
      here = false;
      work.current?.abort();
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const chapter = { kind, title, language, file, text };
    const wrong = problemWith(chapter);
    setProblem(wrong);
    if (wrong) return;
    const controller = new AbortController();
    work.current = controller;
    try {
      const book = await addChapter(chapter, setStep, controller.signal);
      router.push(`/read/${book.id}`);
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "CANCELLED")) setProblem(explainError(error));
    } finally {
      setStep(null);
    }
  };

  const now = step && progress(step);
  return (
    <div className="add">
      <form onSubmit={submit} aria-busy={step !== null}>
        <div className="switch" role="group" aria-label="What you are adding">
          {KINDS.map((k) => (
            <button
              key={k.kind} type="button" aria-pressed={kind === k.kind} disabled={step !== null}
              onClick={() => {
                setKind(k.kind);
                setFile(null);
                setProblem(null);
              }}
            >
              {k.label}
            </button>
          ))}
        </div>
        <fieldset disabled={step !== null || live === false}>
          <label>Title<input value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} autoComplete="off" /></label>
          <label>Written in
            <select value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
              {LANGS.map((l) => <option key={l} value={l}>{LANG_NAMES[l]}</option>)}
            </select>
          </label>
          {kind === "text" ? (
            <label className="add-wide">The chapter
              <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} />
              <small>{text.length.toLocaleString("en-IN")} of {MAX_CHARS.toLocaleString("en-IN")} characters</small>
            </label>
          ) : (
            <label className="add-wide file">
              <span className="link">{kind === "pdf" ? "Choose a PDF" : "Choose or take a photo"}</span>
              <input
                key={kind} type="file" accept={kind === "pdf" ? "application/pdf" : "image/*"}
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setProblem(null);
                }}
              />
              <small>{file ? file.name : kind === "pdf" ? "Up to 4 MB and 20 pages." : "One page, flat and well lit."}</small>
            </label>
          )}
          <button type="submit" className="press">Draw the map</button>
        </fieldset>
        <div className="add-status" role="status">
          {now && (
            <>
              <p>{now.words}</p>
              <progress max={1} value={now.share ?? undefined} aria-label={now.words} />
              <button type="button" className="link" onClick={() => work.current?.abort()}>Stop</button>
            </>
          )}
          {problem && <p className="add-problem">{problem}</p>}
          {live === false && <p>Adding a chapter needs a Sarvam key, and this copy has none. The chapters above work without one.</p>}
        </div>
        <p className="quiet">Your chapter is kept in this browser. Files you upload are held by Sarvam Document AI for 8 days.</p>
      </form>
      {shelf.length > 0 && (
        <div className="shelf">
          <h3>Chapters on this device</h3>
          <ul>{shelf.map((s) => <li key={s.id}><Link href={`/read/${s.id}`}>{s.title}</Link> <span className="quiet">{s.ideas} ideas</span></li>)}</ul>
        </div>
      )}
    </div>
  );
}
