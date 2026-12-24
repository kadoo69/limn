// Asks the running app 40 everyday beliefs and prints what the shelf answers, one table row each.
// Usage: node scripts/shelf-check.mjs http://localhost:3203   (costs 80 Prism calls)
const BELIEFS = [
  "Talent matters more than practice.",
  "I work hard now so I can enjoy life after I retire.",
  "Life is too short to do everything I want.",
  "Being busy means I am doing well.",
  "Money buys freedom.",
  "Being rich is the goal of a good life.",
  "You should always get even with people who wrong you.",
  "It is healthy to let your anger out immediately.",
  "I don't need friends, I can handle my problems alone.",
  "Fitting in is the smart thing to do.",
  "Changing your mind shows weakness.",
  "New technology always makes our lives better.",
  "My phone makes me smarter.",
  "Some opinions are so wrong they should be banned.",
  "I don't need to hear the other side, I already know I'm right.",
  "Girls and boys are naturally suited to different things.",
  "My country comes before everything else.",
  "I want to be remembered after I die.",
  "Travelling somewhere new will fix how I feel.",
  "If I can't do something perfectly, I shouldn't bother.",
  "When you argue, you should sound completely certain.",
  "Violence is the only thing that gets results.",
  "If a law is passed, you must obey it.",
  "I should read every book cover to cover.",
  "बिना कॉलेज गए कोई पढ़ा-लिखा नहीं हो सकता।",
  "पैसा ही असली ताकत है।",
  "जो बहुमत कहता है वही सही होता है।",
  "Yaar, news roz follow karna zaroori hai.",
  "Doosron ko copy karke hi success milti hai.",
  "Mere paas bahut time hai, baad mein kar lenge.",
  "Competition se hi log best bante hain.",
  "Gussa aaye toh turant bol dena chahiye.",
  // No book on the shelf speaks to these.
  "Pineapple belongs on pizza.",
  "The universe is expanding.",
  "Cats are better pets than dogs.",
  "I should put my savings into an index fund.",
  "Test cricket is better than T20.",
  "मुझे बारिश का मौसम सबसे अच्छा लगता है।",
  "Kal mera exam hai aur main nervous hoon.",
  "Python is easier to learn than C++.",
];

const [base] = process.argv.slice(2);
if (!base) throw new Error("Usage: node scripts/shelf-check.mjs <app address>");

const quote = (line) => `${line.author}, ${line.idea}: ${line.passage.replaceAll("|", "/")}`;

console.log("| # | Belief | Answer | Line | Also | Verdict |\n|---|---|---|---|---|---|");
for (const [i, text] of BELIEFS.entries()) {
  const res = await fetch(`${base}/api/answer`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`${res.status} on belief ${i + 1}: ${JSON.stringify(body)}`);
  const also = body.others.map((o) => `${o.kind} ${o.line.author}, ${o.line.idea}`).join("; ");
  console.log(`| ${i + 1} | ${text} | ${body.kind} | ${body.line ? quote(body.line) : ""} | ${also} | |`);
}
