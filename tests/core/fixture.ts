import type { BookGraph, BookPage, ConceptEdge, ConceptNode, ScoredNode } from "@/lib/types";

export const SAMPLE_PAGES: BookPage[] = [
  {
    page: 1,
    text:
      "The phenomena of habit in living beings are due to the plasti-\ncity of the organic materials of which their bodies are composed. " +
      "A path once traversed by a nerve-current might be expected to follow the law of most of the paths we know, and to be scooped out and made more permeable than before.",
  },
  {
    page: 2,
    text:
      "Habit simplifies the movements required to achieve a given result, makes them more accurate and diminishes fatigue. " +
      "Habit diminishes the conscious attention with which our acts are performed. " +
      "Habit is thus the enormous \u201cflywheel of society\u201d, its most precious conservative agent.",
  },
];

export const SAMPLE_NODES: ConceptNode[] = [
  {
    id: "n_plasticity",
    title: "Organic Plasticity",
    summary: "Living tissue is weak enough to yield to repeated influence yet strong enough to hold its new shape.",
    keyMechanism:
      "Repeated external impulses alter organic structure gradually without breaking it, leaving lasting changes in physical form.",
    commonMisconception: "Habits are purely mental intentions that do not alter physical nervous pathways.",
    verbatimPassage:
      "The phenomena of habit in living beings are due to the plasti-\ncity of the organic materials of which their bodies are composed.",
    pageNumber: 1,
    grounded: true,
    depth: 0,
    questions: {
      open: "Why does physical plasticity make habit formation possible in living beings?",
      narrower: "What two opposing properties must tissue have so a habit can both form and endure?",
      devil: "If tissue were completely rigid, would habits be even stronger once formed?",
      fresh: "How does a jacket creasing along the same fold illustrate organic plasticity?",
    },
  },
  {
    id: "n_pathways",
    title: "Nerve Pathways",
    summary: "Repeated nerve currents scoop out a channel that becomes easier for future impulses to traverse.",
    keyMechanism:
      "Each discharge along a nervous route lowers resistance along that specific channel so subsequent signals flow more freely.",
    commonMisconception: "Every repetition requires the same initial electrical resistance from the nervous system.",
    verbatimPassage:
      "A path once traversed by a nerve-current might be expected to follow the law of most of the paths we know, and to be scooped out and made more permeable than before.",
    pageNumber: 1,
    grounded: true,
    depth: 1,
    questions: {
      open: "What happens inside a nerve channel each time an impulse travels through it?",
      narrower: "Why does the second signal travel faster than the first along the same route?",
      devil: "Could a nerve current simply pick a random path every time and still build a habit?",
      fresh: "How is a repeated neural discharge similar to water carving a stream bed?",
    },
  },
  {
    id: "n_automaticity",
    title: "Reduced Fatigue",
    summary: "Practiced habits simplify sequences of movement, raising accuracy while lowering effort and fatigue.",
    keyMechanism:
      "Streamlined motor chains eliminate wasted motions, improving precision while cutting physical exertion.",
    commonMisconception: "Doing a task accurately always requires more muscular effort than doing it clumsily.",
    verbatimPassage:
      "Habit simplifies the movements required to achieve a given result, makes them more accurate and diminishes fatigue.",
    pageNumber: 2,
    grounded: true,
    depth: 2,
    questions: {
      open: "How does habit change the effort and accuracy of a complex physical movement?",
      narrower: "Why does a beginner tire quickly at the same task an expert performs effortlessly?",
      devil: "Does making movements faster through habit inevitably make them sloppier?",
      fresh: "What happens to wasted motion once a movement sequence becomes habitual?",
    },
  },
  {
    id: "n_attention",
    title: "Freed Attention",
    summary: "Once actions become habitual, conscious awareness can step back from supervising every individual motion.",
    keyMechanism:
      "Routine cues trigger the next step automatically so conscious thought is freed for higher judgment.",
    commonMisconception: "Sustained conscious focus on every micro-step makes routine execution smoother.",
    verbatimPassage:
      "Habit diminishes the conscious attention with which our acts are performed.",
    pageNumber: 2,
    grounded: true,
    depth: 2,
    questions: {
      open: "What happens to conscious attention as a learned action turns into a habit?",
      narrower: "When an expert walks or types, what triggers each next movement if not deliberate thought?",
      devil: "If you paid strict attention to every finger while typing, would you type better?",
      fresh: "Why can you hold a conversation while walking down familiar stairs?",
    },
  },
  {
    id: "n_flywheel",
    title: "Social Flywheel",
    summary: "Habit keeps society stable by preserving established routines and roles across daily life.",
    keyMechanism:
      "Shared habitual routines stabilize social order and prevent constant friction over everyday conduct.",
    commonMisconception: "Social order relies solely on written laws enforced anew each morning.",
    verbatimPassage:
      "Habit is thus the enormous \u201cflywheel of society\u201d, its most precious conservative agent.",
    pageNumber: 2,
    grounded: true,
    depth: 1,
    questions: {
      open: "Why does the chapter call habit the flywheel of society?",
      narrower: "What keeps daily social institutions running smoothly without constant renegotiation?",
      devil: "Would society progress faster if every citizen abandoned all habits overnight?",
      fresh: "In what way does habit act like a conservative force across a community?",
    },
  },
];

// Graph shape:
// n_plasticity -> n_pathways -> n_automaticity
//                            -> n_attention
// n_plasticity -> n_flywheel
// Descendant counts: n_plasticity = 4, n_pathways = 2, leaves = 0.
export const SAMPLE_EDGES: ConceptEdge[] = [
  { from: "n_plasticity", to: "n_pathways", relation: "requires" },
  { from: "n_pathways", to: "n_automaticity", relation: "requires" },
  { from: "n_pathways", to: "n_attention", relation: "extends" },
  { from: "n_plasticity", to: "n_flywheel", relation: "extends" },
];

export function createSampleGraph(): BookGraph {
  return {
    id: "james-habit-test",
    title: "The Principles of Psychology",
    chapter: "Habit",
    author: "William James",
    year: "1890",
    sourceType: "sample",
    sourceNote: "Public domain excerpt (1890).",
    mapAuthor: "test-fixture",
    language: "en-IN",
    pages: SAMPLE_PAGES.map((p) => ({ ...p })),
    nodes: SAMPLE_NODES.map((n) => ({ ...n, questions: { ...n.questions } })),
    edges: SAMPLE_EDGES.map((e) => ({ ...e })),
    droppedUngroundedCount: 0,
  };
}

export const HINDI_PAGES: BookPage[] = [
  {
    page: 1,
    text:
      "अभ्यास से मनुष्य के भीतर एक स्थायी प्रवृत्ति बनती है। " +
      "निरंतर पुनरावृत्ति से कठिन कार्य भी सहज और सरल हो जाता है।",
  },
];

export function createHindiGraph(): BookGraph {
  return {
    id: "hindi-habit-test",
    title: "अभ्यास और स्वभाव",
    chapter: "अध्याय 1",
    sourceType: "sample",
    mapAuthor: "test-fixture",
    language: "hi-IN",
    pages: HINDI_PAGES.map((p) => ({ ...p })),
    nodes: [
      {
        id: "h_abhyas",
        title: "अभ्यास की प्रवृत्ति",
        summary: "बार बार अभ्यास करने से मनुष्य में स्थायी प्रवृत्ति विकसित होती है।",
        keyMechanism:
          "निरंतर दोहराव से मस्तिष्क में स्थायी संस्कार बनते हैं और प्रयास धीरे धीरे घटता जाता है।",
        commonMisconception: "बिना अभ्यास के केवल एक बार सोचने से स्थायी आदत बन जाती है।",
        verbatimPassage: "अभ्यास से मनुष्य के भीतर एक स्थायी प्रवृत्ति बनती है।",
        pageNumber: 1,
        grounded: true,
        depth: 0,
        questions: {
          open: "निरंतर अभ्यास से मनुष्य के स्वभाव में क्या परिवर्तन आता है?",
          narrower: "केवल एक बार प्रयास करने की तुलना में बार बार दोहराने से क्या बदलता है?",
          devil: "क्या बिना दोहराव के केवल इच्छा शक्ति से स्थायी प्रवृत्ति बन सकती है?",
          fresh: "किसी नए कौशल को रोज दोहराने पर वह सहज क्यों लगने लगता है?",
        },
      },
      {
        id: "h_sahajta",
        title: "कार्य की सहजता",
        summary: "पुनरावृत्ति से कठिन काम सरल और कम थकाने वाला बन जाता है।",
        keyMechanism:
          "दोहराए गए कार्यों में अनावश्यक प्रयास हटता है जिससे कठिन काम सहजता से पूरा होता है।",
        commonMisconception: "कठिन काम हमेशा उतनी ही कठिनाई से होता रहता है।",
        verbatimPassage: "निरंतर पुनरावृत्ति से कठिन कार्य भी सहज और सरल हो जाता है।",
        pageNumber: 1,
        grounded: true,
        depth: 1,
        questions: {
          open: "लगातार दोहराने के बाद कठिन कार्य सरल क्यों हो जाता है?",
          narrower: "शुरुआत की कठिनाई और बाद की सहजता के बीच क्या अंतर है?",
          devil: "क्या हर बार दोहराने से काम और अधिक थकाने वाला नहीं होना चाहिए?",
          fresh: "रोज लिखने या पढ़ने से गति और सरलता क्यों बढ़ती है?",
        },
      },
    ],
    edges: [{ from: "h_abhyas", to: "h_sahajta", relation: "requires" }],
    droppedUngroundedCount: 0,
  };
}

export const GOOD_EXPLANATION =
  "Repeated nervous signals gradually reshape biological tissue without destroying its structure, carving permeable channels that carry future impulses with far less effort and conscious supervision.";

export const HINDI_EXPLANATION =
  "लगातार दोहराव से मस्तिष्क के भीतर मजबूत संस्कार विकसित होते हैं जिससे कठिन काम धीरे धीरे सरल बनते हैं और कम थकान लगती है।";

export function makeScored(
  nodeId: string,
  overrides: Partial<Omit<ScoredNode, "nodeId">> = {}
): ScoredNode {
  return {
    nodeId,
    explained: 0.05,
    mentioned: 0.05,
    contradicted: 0.0,
    absent: 0.9,
    ...overrides,
  };
}
