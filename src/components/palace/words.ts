const list = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** What the pages of the palace say, beside what the drawing says for itself in citadel/words. */
export const tell = {
  palace: "Your palace",
  /** What this place is, for whoever sees it for the first time. */
  about: "What is a memory palace?",
  aboutOld: "It is an old way to remember: you put each thing you want to keep in a place you can walk through.",
  aboutHere: "Here every book is a house. Each idea you remember lights a window, and so does each scene you read in a story.",
  beginning: "The first window is waiting.", begin: "Start with Seneca", seeOne: "See a finished one",
  low: (count: number) => (count === 1 ? "One lamp burns low. Do you still know its idea?" : `${count} lamps burn low. Do you still know their ideas?`),
  fromPage: (page: number | null) => (page === null ? "the next page" : `page ${page}`), again: "Every window is lit.",
  sayIt: "Say this in your own words:", goOnIn: "Go on in", goOn: "Go on from",
  light: "Light its window", look: "Look inside", readOn: "Read on", readOnHow: (page: number | null) => (page === null ? "Go on in the book." : `The next window is on page ${page}.`),
  walk: "Walk through it", walkHow: "See which ideas you still know.",
  readTogether: "Read together", togetherHow: "A friend's lamp hangs beside yours.", withNames: (names: string[]) => `${list(names)} ${names.length > 1 ? "read" : "reads"} it with you.`,
  notRead: "Dark until you have read this scene.",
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
  ownShare: "The text of this book is kept on Limn's server so your friend can open it. It goes when you both leave.",
  thisBook: "this book",
  opening: "Opening the link", invited: (names: string[], title: string) => (names.length ? `${list(names)} ${names.length > 1 ? "are" : "is"} reading ${title}.` : `${title}, read together.`),
  comeIn: "Come in",
  offline: "Your last words have not reached your friends yet. They go as soon as the connection is back.",
  gone: "This shared place is no longer there. Everything you made is still here.", goneKeep: "Go on alone",
  unsafe: "This browser is not keeping anything, so your rooms will be gone when you leave.",
  example: "An example, with example friends.", exampleOut: "Go to your own palace",
  // On the reading page, which speaks English or Hindi.
  offer: { en: "Keep one idea from this part in your palace", hi: "इस भाग का एक विचार अपने महल में रखें" },
};
