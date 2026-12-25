# Does the shelf answer well?

Run on 2026-12-24 against the running app with 13 books and 164 ideas: `node scripts/shelf-check.mjs http://localhost:3100`.

Five stories were added on 2026-12-25, so the shelf now holds 18 books and 232 ideas, close to the 254 one question can choose from. This run is from before them and has not been repeated.

40 everyday beliefs in English, Hindi and Hinglish. 32 are about something on the shelf, 8 are not.

- 32 of 32 got a line from a book. 30 fit, 2 are weak.
- 8 of 8 that no book speaks to got silence.

We wrote the beliefs ourselves with the shelf in mind, and the verdicts are one reader's judgement, so this shows that the shelf behaves, not how it does with everybody.

| # | Belief | Answer | Line | Also | Verdict |
|---|---|---|---|---|---|
| 1 | Talent matters more than practice. | against | Adam Smith, Talent as an effect: the very different genius which appears to distinguish men of different professions, when grown up to maturity, is not upon many occasions so much the cause, as the effect of the division of labour. |  | fits |
| 2 | I work hard now so I can enjoy life after I retire. | against | Henry David Thoreau, Earning to live later: This spending of the best part of one’s life earning money in order to enjoy a questionable liberty during the least valuable part of it | against Lucius Annaeus Seneca, Retirement comes late | fits |
| 3 | Life is too short to do everything I want. | against | Lucius Annaeus Seneca, Long enough if used: Life is long enough, if you know how to use it. |  | fits |
| 4 | Being busy means I am doing well. | against | Lucius Annaeus Seneca, Old age unnoticed: busy people never notice that they are moving till they are at the end of it. | against Henry David Thoreau, No leisure to live | fits |
| 5 | Money buys freedom. | against | Henry David Thoreau, Earning to live later: This spending of the best part of one’s life earning money in order to enjoy a questionable liberty during the least valuable part of it | against Francis Bacon, Riches are baggage | fits |
| 6 | Being rich is the goal of a good life. | against | Rabindranath Tagore, Limits keep health: We know that to exceed that limit is to exceed the limit of health. | against Francis Bacon, Use only in giving; against Henry David Thoreau, Earning to live later | weak: the line needs its context |
| 7 | You should always get even with people who wrong you. | against | Francis Bacon, Forgiving is higher: in taking revenge, a man is but even with his enemy; but in passing it over, he is superior | against Marcus Aurelius, Revenge by difference; against M. K. Gandhi, Courage not weakness | fits |
| 8 | It is healthy to let your anger out immediately. | against | Francis Bacon, Buy time first: in all refrainings of anger, it is the best remedy to win time |  | fits |
| 9 | I don't need friends, I can handle my problems alone. | against | Francis Bacon, Heart needs a friend: no receipt openeth the heart, but a true friend | against Marcus Aurelius, Made for cooperation | fits |
| 10 | Fitting in is the smart thing to do. | against | Ralph Waldo Emerson, Conformity against self: Society everywhere is in conspiracy against the manhood of every one of its members. |  | fits |
| 11 | Changing your mind shows weakness. | against | Marcus Aurelius, Willing to be wrong: If any man is able to convince me and show me that I do not think or act right, I will gladly change | against Ralph Waldo Emerson, Foolish consistency | fits |
| 12 | New technology always makes our lives better. | against | M. K. Gandhi, Machinery impoverishes: Machinery has begun to desolate Europe. Ruination is now knocking at the English gates. Machinery is the chief symbol of modern civilization; it represents a great sin. | against Ralph Waldo Emerson, Tools weaken us; against Henry David Thoreau, Improved means, unimproved end | fits |
| 13 | My phone makes me smarter. | against | Henry David Thoreau, Improved means, unimproved end: Our inventions are wont to be pretty toys, which distract our attention from serious things. They are but improved means to an unimproved end |  | fits |
| 14 | Some opinions are so wrong they should be banned. | against | John Stuart Mill, Never surely false: We can never be sure that the opinion we are endeavouring to stifle is a false opinion; and if we were sure, stifling it would be an evil still. |  | fits |
| 15 | I don't need to hear the other side, I already know I'm right. | against | John Stuart Mill, Only your side: He who knows only his own side of the case, knows little of that. |  | fits |
| 16 | Girls and boys are naturally suited to different things. | against | Mary Wollstonecraft, Equal standard for both: This was Rousseau's opinion respecting men: I extend it to women | against Adam Smith, Talent as an effect | weak: the line is hard to follow alone |
| 17 | My country comes before everything else. | against | Rabindranath Tagore, Humanity above country: it is my conviction that my countrymen will truly gain their India by fighting against the education which teaches them that a country is greater than the ideals of humanity. |  | fits |
| 18 | I want to be remembered after I die. | against | Marcus Aurelius, Fame is empty: He who has a vehement desire for posthumous fame does not consider that every one of those who remember him will himself also die very soon |  | fits |
| 19 | Travelling somewhere new will fix how I feel. | against | Ralph Waldo Emerson, Travel cannot escape: My giant goes with me wherever I go. |  | fits |
| 20 | If I can't do something perfectly, I shouldn't bother. | against | Benjamin Franklin, Trying still helps: yet I was, by the endeavour, a better and a happier man than I otherwise should have been if I had not attempted it | against Ralph Waldo Emerson, Foolish consistency | fits |
| 21 | When you argue, you should sound completely certain. | against | Benjamin Franklin, Speak with diffidence: a positive and dogmatical manner in advancing your sentiments may provoke contradiction and prevent a candid attention. | against Ralph Waldo Emerson, Foolish consistency | fits |
| 22 | Violence is the only thing that gets results. | against | M. K. Gandhi, Courage not weakness: What do you think? Wherein is courage required--in blowing others to pieces from behind a cannon or with a smiling face to approach a cannon and to be blown to pieces? | against Marcus Aurelius, Revenge by difference; against Rabindranath Tagore, Rivalry ends violently | fits |
| 23 | If a law is passed, you must obey it. | against | M. K. Gandhi, Unjust laws: That we should obey laws whether good or bad is a new-fangled notion. There was no such thing in former days. |  | fits |
| 24 | I should read every book cover to cover. | against | Francis Bacon, Some books chewed: Some books are to be tasted, others to be swallowed, and some few to be chewed and digested |  | fits |
| 25 | बिना कॉलेज गए कोई पढ़ा-लिखा नहीं हो सकता। | against | Benjamin Franklin, Reading repairs schooling: set apart an hour or two each day, and thus repair'd in some degree the loss of the learned education my father once intended for me. |  | fits |
| 26 | पैसा ही असली ताकत है। | against | Francis Bacon, Use only in giving: Of great riches there is no real use, except it be in the distribution; the rest is but conceit. | against Rabindranath Tagore, Limits keep health | fits |
| 27 | जो बहुमत कहता है वही सही होता है। | against | M. K. Gandhi, Majority can be wrong: All reforms owe their origin to the initiation of minorities in opposition to majorities. |  | fits |
| 28 | Yaar, news roz follow karna zaroori hai. | against | Henry David Thoreau, News is not needed: I am sure that I never read any memorable news in a newspaper. |  | fits |
| 29 | Doosron ko copy karke hi success milti hai. | against | Ralph Waldo Emerson, Imitation is suicide: envy is ignorance; that imitation is suicide; that he must take himself for better, for worse, as his portion |  | fits |
| 30 | Mere paas bahut time hai, baad mein kar lenge. | against | Lucius Annaeus Seneca, Waiting loses today: there is no such obstacle to true living as waiting | against Marcus Aurelius, Only the present | fits |
| 31 | Competition se hi log best bante hain. | against | Rabindranath Tagore, Rivalry ends violently: The spirit of conflict and competition is allowed the full freedom of its reckless career. And because its genesis is the greed of wealth and power it can never come to any other end but to a violent death. | against Marcus Aurelius, Made for cooperation | fits |
| 32 | Gussa aaye toh turant bol dena chahiye. | against | Francis Bacon, Buy time first: in all refrainings of anger, it is the best remedy to win time |  | fits |
| 33 | Pineapple belongs on pizza. | silent |  |  | right to stay silent |
| 34 | The universe is expanding. | silent |  |  | right to stay silent |
| 35 | Cats are better pets than dogs. | silent |  |  | right to stay silent |
| 36 | I should put my savings into an index fund. | silent |  |  | right to stay silent |
| 37 | Test cricket is better than T20. | silent |  |  | right to stay silent |
| 38 | मुझे बारिश का मौसम सबसे अच्छा लगता है। | silent |  |  | right to stay silent |
| 39 | Kal mera exam hai aur main nervous hoon. | silent |  |  | right to stay silent |
| 40 | Python is easier to learn than C++. | silent |  |  | right to stay silent |
