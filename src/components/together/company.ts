import { cellsOf, spotsOf, type Spot } from "@/lib/client/ahead";
import { partsOf, type Part } from "@/lib/client/sittings";
import type { Together, TogetherState } from "@/lib/client/together";
import type { Highlight, Mate, PageNote } from "@/lib/together/types";
import type { BookGraph } from "@/lib/types";
import { exampleMates, hasExample } from "./exampleFriend";
import { storeOf } from "./store";

export interface CompanyState extends TogetherState {
  /** The friends are only an example, and nothing leaves this browser. */
  example: boolean;
  /** Friends' notes and highlights that came while the reader was here. */
  landed: string[];
}

const EXAMPLE = "limn:example:";

/** Who is reading this book with the reader: nobody, real friends, or the example ones. The page asks here and does not mind which. */
export class Company {
  private readonly real: Together;
  private readonly listeners = new Set<() => void>();
  readonly parts: Part[];
  readonly cells: Map<string, string[]>;
  readonly spots: Map<string, Spot>;
  private friend: { mates: Mate[]; notes: PageNote[]; opened: string[] } | null = null;
  private landed: string[] = [];
  private readonly empty: CompanyState;
  private state: CompanyState;
  /** The sentence the reader is at. It changes often, so nothing listens to it: it is looked at when somebody asks. */
  here: string | null = null;

  constructor(readonly book: BookGraph) {
    this.parts = partsOf(book);
    this.cells = cellsOf(this.parts);
    this.spots = spotsOf(this.parts);
    this.real = storeOf(book);
    this.empty = { ...this.real.getOnServer(), example: false, landed: [] };
    this.state = this.empty;
  }

  subscribe = (changed: () => void) => {
    this.listeners.add(changed);
    return () => void this.listeners.delete(changed);
  };
  get = () => this.state;
  getOnServer = () => this.empty;

  /** Opens the connection, and brings the example friends back after a reload. */
  open = () => {
    const unheard = this.real.subscribe(this.changed);
    const close = this.real.open();
    this.changed();
    if (sessionStorage.getItem(EXAMPLE + this.book.id)) this.meetExample();
    return () => {
      unheard();
      close();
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
      const marksOf = (mates: Mate[]) => mates.flatMap((m) => [...m.notes, ...m.highlights].map(({ id }) => id));
      const had = new Set(marksOf(before.mates));
      this.landed = [...this.landed, ...marksOf(shown.mates).filter((id) => !had.has(id) && !this.landed.includes(id))];
    }
    this.state = { ...shown, example: friend !== null, landed: this.landed };
    this.listeners.forEach((tell) => tell());
  };

  // ---- The example friends

  get hasExample(): boolean {
    return hasExample(this.book.id);
  }

  meetExample = () => {
    if (this.friend || !this.hasExample || (this.state.phase !== "alone" && this.state.phase !== "gone")) return;
    sessionStorage.setItem(EXAMPLE + this.book.id, "on");
    this.friend = { mates: exampleMates(this.book.id, this.cells), notes: [], opened: [] };
    this.changed();
  };

  leaveExample = () => {
    sessionStorage.removeItem(EXAMPLE + this.book.id);
    this.friend = null;
    this.landed = [];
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

  /** at: null while the reader is not on a page. Told also while alone, so that a friend who comes in and asks can be answered. */
  at = (part: string | null, at: string | null) => {
    this.here = at ?? this.here;
    if (!this.friend) this.real.at({ part, at, writing: null });
  };
}
