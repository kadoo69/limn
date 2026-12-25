"use client";

import { lazy, Suspense, useEffect, useSyncExternalStore } from "react";
import { askedStore, stopShowing, type Asked } from "./asked";

function Lost({ asked }: { asked: Asked }) {
  useEffect(() => stopShowing(asked), [asked]);
  return null;
}
const fetchTour = () => import("./Tour");
/** Its code comes once the page has come to rest, so a press is answered at once. Without a connection the page simply stays as it is. */
const Tour = lazy(() => fetchTour().then((m) => ({ default: m.Tour }), () => ({ default: Lost })));

/** The look around, over whatever page is open. Until it is asked for there is nothing here. */
export function Around() {
  const asked = useSyncExternalStore(askedStore.subscribe, askedStore.get, askedStore.getOnServer);
  useEffect(() => {
    const timer = setTimeout(() => void fetchTour().catch(() => {}), 1200);
    return () => clearTimeout(timer);
  }, []);
  return asked && <Suspense><Tour key={asked.turn} asked={asked} /></Suspense>;
}
