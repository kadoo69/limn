"use client";

import { useRef, type ReactNode } from "react";
import { desk } from "@/lib/client/addChapter";

const ACCEPT = "application/pdf,.pdf,image/*,text/plain,.txt,.md";

/** A real button that opens the file chooser, so there is no browser control to look at or to hover over. */
export function FileButton({ className, children, accept = ACCEPT, disabled }: { className: string; children: ReactNode; accept?: string; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={() => input.current?.click()}>{children}</button>
      <input
        ref={input} type="file" multiple hidden accept={accept}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // Choosing the same file again should work.
          void desk.open(files);
        }}
      />
    </>
  );
}
