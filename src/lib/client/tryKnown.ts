/** One thing people say about each book on the shelf: half of it the author would sign, half they would not. */
const TRY: Record<string, string> = {
  "adam-smith-division-of-labour": "Doing one small job all day makes you quick at it. Some people are simply born talented.",
  "william-james-habit": "Habits get easier each time because the brain makes a path. You can change yourself completely at any age.",
  "premchand-sahitya-ka-uddeshya": "साहित्य को जीवन की सच्चाई दिखानी चाहिए। साहित्य सिर्फ़ मनोरंजन के लिए होता है।",
  "gandhi-hind-swaraj": "What most people decide is not always right. Machines make every country richer.",
  "tagore-nationalism": "Greedy people never feel they have enough. Competition brings out the best in people and in nations.",
  "emerson-self-reliance": "You should trust your own thoughts. Travelling somewhere new will fix how I feel.",
  "thoreau-walden": "People work their whole life for things they do not need. It is important to follow the news every day.",
  "mill-on-liberty": "You have to hear the other side to know your own. Some opinions are so wrong that they should be banned.",
  "marcus-aurelius-meditations": "What upsets me is my own judgement of a thing. I want to be remembered after I die.",
  "wollstonecraft-rights-of-woman": "Boys and girls should get the same education. Not having to work or manage anything is the best luck a woman can have.",
  "seneca-shortness-of-life": "Life feels short because we waste so much of it. I will enjoy myself once I retire.",
  "bacon-essays": "A friend makes a trouble half as heavy. You should always get even with people who wrong you.",
  "franklin-autobiography": "Good habits are easier to build one at a time. When you argue, you should sound completely certain.",
};

export const tryKnown = (bookId: string): string | null => TRY[bookId] ?? null;
