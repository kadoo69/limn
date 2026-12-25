"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { By } from "../By";
import { still } from "../home/still";
import { CloseIcon } from "../icons";
import { askedStore, showAround, stopShowing, type Asked } from "./asked";
import { Lantern, wayBack } from "./lantern";
import { controlOf, findOnPage, present, SAYS, TOURS, type Stop } from "./stops";
import s from "./Tour.module.css";

const LEAVE_MS = 360;
const SWAP_MS = 150;
/** A page that has just been opened puts its controls out one after the other. */
const CALM_MS = 300;
const LONGEST_MS = 8_000;
const CAN_FOCUS = "a[href], button:not(:disabled), input, textarea, select, [tabindex]";
/** Where the keyboard goes when the control the tour was asked for with is gone. */
const ENTRANCES = ['[data-tour="around"]', '[data-tour="menu"]', '[data-tour="more"]', '[data-tour="look"]'];
const holding = (el: Element) => (el.matches(CAN_FOCUS) ? el : el.querySelector(CAN_FOCUS)) as HTMLElement | null;

/** Somebody with a lamp shows the reader round. The page grows dim, one control stands in the light, and one line says what it is for. */
export function Tour({ asked }: { asked: Asked }) {
  const { spot, lang } = asked;
  const t = SAYS[lang];
  const { stops: all, next: after } = TOURS[spot];
  const router = useRouter();
  const path = usePathname();
  const [stops, setStops] = useState<Stop[]>([]);
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const id = useId();
  const light = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const around = useRef<HTMLDivElement>(null);
  const safe = useRef<HTMLElement>(null);
  const onward = useRef<HTMLButtonElement>(null);
  const lantern = useRef<Lantern | null>(null);
  const start = useRef({ top: 0, focus: null as HTMLElement | null, path: "" });
  const gone = useRef(false);
  const swap = useRef(0);
  const lit = useRef<Element | null>(null);
  const stop = stops[at];
  const last = at === stops.length - 1;
  const here = asked.path === null || asked.path === path;

  /** back: to where the reader was. Without it they have pressed something and are on their way. */
  const leave = useCallback((back: boolean) => {
    if (gone.current) return;
    gone.current = true;
    clearTimeout(swap.current);
    setLeaving(true);
    const { top, focus } = start.current;
    if (!back) return void setTimeout(() => stopShowing(asked), LEAVE_MS);
    lantern.current?.end();
    const from = performance.now();
    wayBack(top, still(), () => setTimeout(() => {
      if (askedStore.get() !== asked) return;
      stopShowing(asked);
      const to = focus?.isConnected && focus.getClientRects().length > 0 ? focus : ENTRANCES.map(findOnPage).find(Boolean);
      (to as HTMLElement | undefined)?.focus({ preventScroll: true });
    }, Math.max(0, LEAVE_MS - (performance.now() - from))));
  }, [asked]);

  // Which of the stops are on this page is known once the page has come to rest.
  useEffect(() => {
    if (!here) return;
    let [timer, count, since] = [0, -1, 0];
    const from = performance.now();
    const look = () => {
      const found = present(all, findOnPage);
      const now = performance.now();
      if (found.length !== count) [count, since] = [found.length, now];
      const coming = asked.path !== null || document.querySelector('[data-lamplit][data-ready="false"]') !== null;
      const calm = !coming || now - since > CALM_MS;
      if (found.length > 0 && calm && (document.querySelector('[data-lamplit][data-ready="false"]') === null || now - from > LONGEST_MS)) {
        const active = document.activeElement;
        start.current = { top: window.scrollY, focus: active instanceof HTMLElement && active !== document.body ? active : asked.from, path: location.pathname };
        return setStops(found);
      }
      if (now - from > LONGEST_MS) return stopShowing(asked);
      timer = window.setTimeout(look, 60);
    };
    // A slip the tour was asked for on is put away first.
    timer = window.setTimeout(look, 40);
    return () => clearTimeout(timer);
  }, [all, asked, here]);

  // The light, for as long as it is needed.
  const ready = stops.length > 0;
  useEffect(() => {
    if (!ready || !light.current || !words.current || !around.current || !safe.current) return;
    const lamp = new Lantern({ light: light.current, words: words.current, around: around.current, safe: safe.current }, still(), () => leave(false));
    lantern.current = lamp;
    const html = document.documentElement;
    html.dataset.touring = "";
    const how = { passive: true };
    window.addEventListener("wheel", lamp.letGo, how);
    window.addEventListener("touchmove", lamp.letGo, how);
    onward.current?.focus({ preventScroll: true });
    return () => {
      lamp.end();
      delete html.dataset.touring;
      window.removeEventListener("wheel", lamp.letGo);
      window.removeEventListener("touchmove", lamp.letGo);
    };
  }, [ready, leave]);

  const go = useCallback((to: number) => {
    if (gone.current || to < 0 || to >= stops.length) return;
    setShown(false);
    clearTimeout(swap.current);
    // The old words go before the new ones are set, so nobody sees them change.
    swap.current = window.setTimeout(() => setAt(to), SWAP_MS);
  }, [stops]);

  // One stop. Its control works as always, and whoever uses it does not need the tour any more.
  useEffect(() => {
    if (!stop) return;
    const control = controlOf(stop);
    lit.current = control;
    if (!control) {
      // It went away in the meantime. Those that are left are counted again.
      const left = present(stops, findOnPage);
      if (left.length === 0) { leave(true); return; }
      const timer = setTimeout(() => { setStops(left); setAt(Math.min(at, left.length - 1)); });
      return () => clearTimeout(timer);
    }
    lantern.current?.to(control, () => setShown(true));
    const used = () => leave(false);
    control.addEventListener("click", used);
    control.addEventListener("input", used);
    return () => {
      control.removeEventListener("click", used);
      control.removeEventListener("input", used);
    };
  }, [stop, stops, at, leave]);

  // A window that changes its shape may show other controls.
  useEffect(() => {
    if (!stop) return;
    let timer = 0;
    const turned = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const now = present(all, findOnPage);
        if (now.length === 0) return leave(true);
        const same = now.indexOf(stop);
        setStops(now);
        setAt(same >= 0 ? same : Math.min(at, now.length - 1));
      }, 180);
    };
    window.addEventListener("resize", turned);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", turned);
    };
  }, [all, stop, at, leave]);

  // The page has its own keys. While the light is on, they wait.
  useEffect(() => {
    if (!stop) return;
    const pressed = (e: KeyboardEvent) => {
      if (gone.current || e.metaKey || e.ctrlKey || e.altKey) return;
      const control = lit.current;
      const active = document.activeElement;
      const using = control !== null && active !== null && control.contains(active);
      if (e.key === "Tab") {
        const ways = [...(words.current?.querySelectorAll<HTMLElement>("button") ?? []), ...(control ? [holding(control)] : [])].filter((el) => el !== null);
        const now = ways.indexOf(active as HTMLElement);
        ways.at((now + (e.shiftKey ? -1 : 1)) % ways.length)?.focus({ preventScroll: true });
        e.preventDefault();
      } else if (e.key === "Escape") {
        e.preventDefault();
        leave(true);
      } else if (using) return;
      else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        go(at + (e.key === "ArrowRight" ? 1 : -1));
      } else if (e.key === "Enter" && !(active?.matches("button") && words.current?.contains(active))) {
        e.preventDefault();
        if (last) leave(true); else go(at + 1);
      }
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", pressed, true);
    return () => window.removeEventListener("keydown", pressed, true);
  }, [stop, at, last, go, leave]);

  // Whoever goes to another page has gone on.
  useEffect(() => {
    if (ready && start.current.path !== path) stopShowing(asked);
  }, [ready, path, asked]);
  useEffect(() => {
    const back = () => leave(false);
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [leave]);

  if (!stop) return null;
  const says = { lang, children: stop[lang] ?? stop.en };
  return createPortal(
    <div className={s.tour} data-leaving={leaving || undefined}>
      <canvas ref={light} className={s.light} aria-hidden="true" />
      <i ref={safe} className={s.safe} />
      <div ref={around} className={s.around} onClick={() => leave(true)} />
      <div ref={words} className={s.words} data-shown={shown} role="dialog" aria-label={t.name} aria-describedby={id} lang={lang}>
        <p id={id} className={s.says} aria-live="polite" {...says} />
        {stop.by && <p className={s.by}><By {...stop.by} lang={lang} /></p>}
        <div className={s.ways}>
          <button ref={onward} type="button" className="press" onClick={() => (last ? leave(true) : go(at + 1))}>{last ? t.done : t.next}</button>
          {at > 0 && <button type="button" className={`link ${s.back}`} onClick={() => go(at - 1)}>{t.back}</button>}
          <span className={s.count}>{t.count(at + 1, stops.length)}</span>
          <button type="button" className={`round ${s.close}`} aria-label={t.close} title={t.close} onClick={() => leave(true)}><CloseIcon /></button>
        </div>
        {last && after && (
          <button type="button" className={`link onward ${s.after}`} onClick={() => { router.push(after.path); showAround(after.spot, lang, null, after.path); }}>{after[lang] ?? after.en}</button>
        )}
      </div>
    </div>,
    document.body,
  );
}
