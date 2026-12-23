"use client";

import { useEffect, useState } from "react";
import s from "./add.module.css";

interface Props {
  number: number;
  load: (number: number) => Promise<Blob | null>;
  /** Told when the page leaves the screen, so a picture nobody will see is not drawn. */
  skip?: (number: number) => void;
}

/** One of the reader's own pages, small. Blank paper until its picture is drawn. */
export function PageFace({ number, load, skip }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    let made: string | null = null;
    load(number).then(
      (blob) => {
        if (!here || !blob) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      },
      () => {}, // The page stays blank. It can still be chosen and read.
    );
    return () => {
      here = false;
      skip?.(number);
      if (made) URL.revokeObjectURL(made);
    };
  }, [number, load, skip]);
  return <span className={s.face} data-drawn={url !== null} style={url ? { backgroundImage: `url(${url})` } : undefined} />;
}
