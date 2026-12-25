"use client";

import { lazy, Suspense, useEffect, useSyncExternalStore } from "react";
import { askedStore, stopShowing } from "./asked";

function Lost() {
  useEffect(stopShowing, []);
  return null;
}
/** Its code comes when somebody asks. Without a connection the page simply stays as it is. */
const Tour = lazy(() => import("./Tour").then((m) => ({ default: m.Tour }), () => ({ default: Lost })));

/** The look around, over whatever page is open. Until it is asked for there is nothing here. */
export function Around() {
  const asked = useSyncExternalStore(askedStore.subscribe, askedStore.get, askedStore.getOnServer);
  return asked && <Suspense><Tour key={`${asked.spot} ${asked.path}`} asked={asked} /></Suspense>;
}
