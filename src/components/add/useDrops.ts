import { useEffect, useState, type RefObject } from "react";
import { desk } from "@/lib/client/addChapter";

/** Shorter pastes are far more likely to be a slip than a chapter. */
const FEWEST_PASTED = 200;

function inView(el: HTMLElement): boolean {
  const { top, bottom } = el.getBoundingClientRect();
  return top < window.innerHeight * 0.75 && bottom > window.innerHeight * 0.25;
}

const busy = () => ["working", "opening"].includes(desk.getState().stage);
const carriesFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files") ?? false;
const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * A file may be dropped anywhere on the page, since missing the spot by an inch would otherwise make the browser
 * leave for the file. Text or a picture can also be pasted while this section is on screen.
 */
export function useDrops(root: RefObject<HTMLElement | null>): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const drag = (e: DragEvent) => {
      if (!carriesFiles(e) || e.defaultPrevented) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = busy() ? "none" : "copy";
      setOver(!busy());
    };
    const leave = (e: DragEvent) => {
      if (e.relatedTarget === null) setOver(false);
    };
    const drop = (e: DragEvent) => {
      setOver(false);
      if (!carriesFiles(e) || e.defaultPrevented) return;
      e.preventDefault();
      if (busy()) return;
      void desk.open([...(e.dataTransfer?.files ?? [])]);
      if (root.current && !inView(root.current)) root.current.scrollIntoView({ block: "center" });
    };
    const paste = (e: ClipboardEvent) => {
      if (busy() || typing(e.target) || !root.current || !inView(root.current)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      const text = e.clipboardData?.getData("text/plain") ?? "";
      if (files.length > 0) void desk.open(files);
      else if (text.trim().length >= FEWEST_PASTED) desk.openText(text);
      else return;
      e.preventDefault();
    };
    window.addEventListener("dragenter", drag);
    window.addEventListener("dragover", drag);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("dragenter", drag);
      window.removeEventListener("dragover", drag);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("paste", paste);
    };
  }, [root]);
  return over;
}
