const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** What the pages of the palace say, beside what the drawing says for itself in citadel/words. */
export const tell = {
  palace: "Your palace",
  beginning: "Every book you read becomes a building. Every idea you keep lights a window.", begin: "Start with Seneca", seeOne: "See a finished one",
  lit: (lit: number, all: number) => `${lit} of ${all} ideas lit`, next: "Next:",
  low: (count: number) => (count === 1 ? "one lamp burns low" : `${count} lamps burn low`), fromPage: (page: number | null) => (page === null ? "the next page" : `on from page ${page}`), again: "every idea is lit",
  light: "Light this window", look: "Look inside", readOn: "Read on", readOnHow: (page: number | null) => (page === null ? "Go on in the book." : `The next window is on page ${page}.`),
  walk: "Walk through it", walkHow: "See which ideas you still know.",
  readTogether: "Read together", togetherHow: "A friend's lamp hangs beside yours.", withNames: (names: string[]) => `${list(names)} ${names.length > 1 ? "read" : "reads"} it with you.`,
  opensAt: (page: number | null) => (page === null ? "Dark until you have read its line." : `Dark until you have read page ${page}.`), readPage: (page: number | null) => (page === null ? "Read its line" : `Read page ${page}`),
  how: "Pick a thing to remember it by. Then say the idea in your own words.", more: "More things",
  whyLabel: "The idea in your own words", things: "What stands here", keep: "Keep this idea", change: "Change it", backToPage: "Back to your page",
  say: "Say it", sayDone: "Done", listening: "Listening. Stop for a moment when you are done.", hearing: "Writing down what you said",
  caught: "Your window is lit.", beside: (names: string[]) => `${list(names.map((name) => `${name}'s`))} ${names.length > 1 ? "lamps burn" : "lamp burns"} beside yours.`, you: "You",
  invite: "Read it with up to three friends.",
  inviteHow: "You see a friend's words in a room once you have filled it too.",
  shared: "Your words in this book, old and new, are kept on our server until you leave.",
  name: "Your first name", make: "Make a link", send: "Send a friend this link.", together: (names: string[]) => `You are reading with ${list(names)}.`,
  link: "The link to this book", copy: "Copy the link", copied: "Copied", full: "Four people are reading here, so nobody else can come in.",
  leave: "Leave", leaveSure: "Everything you made comes with you, and your friends can no longer read it.", leaveNow: "Leave and take it along", stay: "Stay",
  mineOnly: "This one stays with you.", mineOnlyHow: "A chapter you added yourself can never be shared. What you put in its rooms stays in this browser.",
  opening: "Opening the link", invited: (names: string[], title: string) => (names.length ? `${list(names)} ${names.length > 1 ? "are" : "is"} reading ${title}.` : `${title}, read together.`),
  comeIn: "Come in",
  offline: "Your last words have not reached your friends yet. They go as soon as the connection is back.",
  gone: "This shared place is no longer there. Everything you made is still here.", goneKeep: "Go on alone",
  unsafe: "This browser is not keeping anything, so your rooms will be gone when you leave.",
  example: "An example, with example friends.", exampleOut: "Go to your own palace",
  // On the reading page, which speaks English or Hindi.
  offer: { en: "Keep one idea from this part in your palace", hi: "इस भाग का एक विचार अपने महल में रखें" },
};
