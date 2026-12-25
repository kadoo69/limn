import { cellsOf, spotsOf, type Spot } from "@/lib/client/ahead";
import { partsOf, type Part } from "@/lib/client/sittings";
import type { Together, TogetherState } from "@/lib/client/together";
import type { Highlight, Mate, PageNote, Place } from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";
import { exampleIdea, exampleMates, exampleWalk } from "./exampleFriend";
import { storeOf } from "./store";

export interface CompanyState extends TogetherState {
  /** The friends are only an example, and nothing leaves this browser. */
  example: boolean;
  /** Friends' highlights the reader has come to on this visit. The others are held back. */
  reached: string[];
  /** Notes that came while the reader was here. One on a line they have already passed is said in the bar. */
  landed: string[];
  /** Highlights that friends made while the reader was here. */
  drawn: string[];
}

const EXAMPLE = "limn:example:";
/** An example friend stays at a line about this long. */
const STAYS_MS = 11_000;

/** Who is reading this book with the reader: nobody, real friends, or the example ones. The page asks here and does not mind which. */
export class Company {
  private readonly real: Together;
  private readonly listeners = new Set<() => void>();
  private readonly hereListeners = new Set<() => void>();
  readonly parts: Part[];
  readonly cells: Map<string, string[]>;
  readonly spots: Map<string, Spot>;
  private friend: { mates: Mate[]; notes: PageNote[]; opened: string[] } | null = null;
  private walking = 0;
  private reached: string[] = [];
  private landed: string[] = [];
  private drawn: string[] = [];
  private readonly empty: CompanyState;
  private state: CompanyState;
  /** The sentence the reader is at. It changes often, so only what shows it listens to it. */
  private here: string | null = null;

  constructor(readonly book: BookGraph) {
    this.parts = partsOf(book);
    this.cells = cellsOf(this.parts);
    this.spots = spotsOf(this.parts);
    this.real = storeOf(book);
    this.empty = { ...this.real.getOnServer(), example: false, reached: [], landed: [], drawn: [] };
    this.state = this.empty;
  }

  subscribe = (changed: () => void) => {
    this.listeners.add(changed);
    return () => void this.listeners.delete(changed);
  };
  get = () => this.state;
  getOnServer = () => this.empty;

  subscribeHere = (changed: () => void) => {
    this.hereListeners.add(changed);
    return () => void this.hereListeners.delete(changed);
  };
  getHere = () => this.here;

  /** Opens the connection, and brings the example friends back after a reload. */
  open = () => {
    const unheard = this.real.subscribe(this.changed);
    const close = this.real.open();
    this.changed();
    if (sessionStorage.getItem(EXAMPLE + this.book.id)) this.meetExample();
    return () => {
      unheard();
      close();
      clearInterval(this.walking);
    };
  };

  private changed = () => {
    const before = this.state;
    const real = this.real.get();
    const { friend } = this;
    const shown: TogetherState = friend
      ? { ...real, phase: "live", id: null, bookId: null, me: { key: "me", name: "", tint: 0 }, notes: friend.notes, mates: friend.mates, opened: friend.opened }
      : real;
    if (before.phase === "live" && shown.phase === "live" && before.id === shown.id && before.example === (friend !== null) && before.mates.length > 0) {
      const had = new Set(before.mates.flatMap((m) => m.notes.map((n) => n.id)));
      this.landed = [...this.landed, ...shown.mates.flatMap((m) => m.notes.flatMap((n) => (had.has(n.id) ? [] : [n.id])))];
      const lay = new Set(before.mates.flatMap((m) => m.highlights.map((h) => h.id)));
      this.drawn = [...this.drawn, ...shown.mates.flatMap((m) => m.highlights.flatMap((h) => (lay.has(h.id) ? [] : [h.id])))];
    }
    this.state = { ...shown, example: friend !== null, reached: this.reached, landed: this.landed, drawn: this.drawn };
    this.listeners.forEach((tell) => tell());
  };

  // ---- The example friends

  get hasExample(): boolean {
    return exampleIdea(this.book.id) !== null;
  }

  meetExample = () => {
    if (this.friend || !this.hasExample || (this.state.phase !== "alone" && this.state.phase !== "gone")) return;
    sessionStorage.setItem(EXAMPLE + this.book.id, "on");
    const walks = exampleWalk(this.book.id);
    let step = 0;
    const stand = () => exampleMates(this.book.id, this.cells).map((mate, i) => {
      const at = walks[i][Math.min(step, walks[i].length - 1)];
      return at ? { ...mate, place: { part: this.spots.get(at)?.part ?? null, at, writing: null } } : mate;
    });
    this.friend = { mates: stand(), notes: [], opened: [] };
    clearInterval(this.walking);
    this.walking = window.setInterval(() => {
      if (!this.friend || document.hidden || step >= Math.max(...walks.map((w) => w.length)) - 1) return;
      step++;
      this.friend = { ...this.friend, mates: stand() };
      this.changed();
    }, STAYS_MS);
    this.changed();
  };

  leaveExample = () => {
    sessionStorage.removeItem(EXAMPLE + this.book.id);
    clearInterval(this.walking);
    this.friend = null;
    this.reached = this.landed = this.drawn = [];
    this.changed();
  };

  // ---- What the reader does

  start = (name: string) => {
    this.leaveExample();
    return this.real.start(name);
  };
  join = (id: string, name: string) => {
    this.leaveExample();
    return this.real.join(id, name);
  };
  leave = () => this.real.leave();

  highlight = (marks: Omit<Highlight, "id">[]) => {
    const now = Date.now().toString(36);
    marks.forEach((mark, i) => this.real.highlight({ ...mark, id: `${now}${i}` }));
  };
  unhighlight = (ids: string[]) => ids.forEach((id) => this.real.unhighlight(id));

  putNote = (note: PageNote) => {
    if (!this.friend) return this.real.putNote(note);
    this.friend = { ...this.friend, notes: [...this.friend.notes.filter((n) => n.id !== note.id), note] };
    this.changed();
  };
  dropNote = (id: string) => {
    if (!this.friend) return this.real.dropNote(id);
    this.friend = { ...this.friend, notes: this.friend.notes.filter((n) => n.id !== id) };
    this.changed();
  };
  openNote = (id: string) => {
    if (this.state.opened.includes(id)) return;
    if (!this.friend) return this.real.openNote(id);
    this.friend = { ...this.friend, opened: [...this.friend.opened, id] };
    this.changed();
  };

  /** A note of the reader's own was stuck down. What they made alone stays theirs, also when they change it later. */
  share = (note: Omit<PageNote, "to">, fresh: boolean) => {
    if (!this.friend && this.state.phase !== "live" && this.state.phase !== "away") return;
    if (fresh || this.state.notes.some((n) => n.id === note.id)) this.putNote({ ...note, to: null });
  };
  unshare = (id: string) => {
    if (this.state.notes.some((n) => n.id === id)) this.dropNote(id);
  };

  /** The reader has come to a friend's highlight, so it is drawn. */
  reach = (id: string) => {
    if (this.reached.includes(id)) return;
    this.reached = [...this.reached, id];
    this.changed();
  };

  at = (place: Place) => {
    if (place.at !== null && place.at !== this.here) {
      this.here = place.at;
      this.hereListeners.forEach((tell) => tell());
    }
    // Also while alone, so that a friend who comes in finds the reader at once.
    if (!this.friend) this.real.at(place);
  };
}
