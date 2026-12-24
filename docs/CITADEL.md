# The Citadel

One line: you and up to three friends read a book, and what each of you remembers is kept in a paper citadel, room by room.

The track asks for "something that helps people read more and remember it". The reading page answers the first half (the guess before a line, "I'm losing interest", stories to step into). The Citadel answers the second, and gives a reason to come back for the first. Anything that serves neither half is left out.

It is a memory palace built from the book's own argument. It must be useful to one person on their own before friends make it better.

## Reading comes first
- The Citadel never shows while someone is reading. No lamp, count or picture of it stands on the reading page.
- At the end of a part the main button is still "Read the next part". Putting an idea in its room is offered once, quietly, below it, and takes under 20 seconds or is passed over at no cost.
- The only way to make the place grow is to read. Every room leads back to its line on the page in one tap.
- Home keeps its first screen, the books and the stories as they are. The palace is one quiet way in, not a new front door.
- If a reader spends longer in the palace than in the book, we have built the wrong thing.

## The palace of books
- All the books stand in one paper city that rises out of one open book, a palace of everything you have read. Each book is a quarter with its own buildings, made from the same kit of parts, so Seneca, Smith and Premchand can be told apart by outline alone. Pressing a quarter leads through its paper gate into that book, seen from close by in the same light. Without WebGL the older flat landscape is shown instead.
- A book you have not read is not a locked prize. It is only open ground, with room left for it.

## Speed
- Scrolling and every movement hold 60 frames a second on a laptop, and stay smooth with the processor slowed four times.
- No task blocks the page for more than 100 ms. Nothing jumps as it loads.
- Shadows on anything that moves are drawn shapes, never live filters, which are slow in Safari.
- Only the building in view is alive. The rest are still pictures.

## What is real about it
- The method of loci works for recall: a 2021 meta-analysis of 13 randomised trials found a medium effect (Twomey and Kroneisen, g = 0.65). Most of that work is about lists of items, not arguments in books, so we make no promise about understanding until we have tested it.
- A place seen for the first time on a screen can serve as well as a familiar one (Legge and others, 2012).
- Splitting a text between people (the jigsaw method) showed no gain in five controlled experiments (Stanczak and others). So nobody is given only a piece. Everyone reads every part.

## The place
- One citadel for one book. One tower for each part (`topics`), in book order, left to right. One room for each idea (`topic.nodeIds`), in order, from the ground up.
- A stair or bridge joins two rooms only where the book joins the two ideas (`edges`). Nothing is there for decoration alone.
- The layout is worked out from the book and never moves. A memory needs its place to stay where it was.

## A room
- It opens once the reader has passed its line on the page. It cannot be filled by someone who has not read.
- The reader puts one object in it from a small set of paper cut-outs and says in a few words why. The choice is the reader's own. For sample books one object is suggested.
- Behind the object are the reader's own words and the author's exact line with its page. One tap opens the page there.

## The walk
- Enter by the gate and pass the rooms in order. Each shows only its object. The reader recalls the idea, then turns the object over.
- The reader says "I had it" or "It had gone". No score, no marks, nobody else is told which.
- A lamp in the window is lit when the idea was recalled. It is due again after 1, 3, 7 and 21 days, and dims when it is due. Forgetting puts it back to 1 day. Nothing is ever taken away or broken.

## Together
- Up to four people, by a link. First names only. No accounts.
- Every person has their own object, words and lamp in each room. A friend cannot light your lamp, because your memory is yours. The windows of the citadel show all the lamps.
- A friend's room opens to you after you have filled your own, so nobody copies and nothing is given away early. Then both sets of words stand side by side over the same line. Seeing it differently is the point.
- There is no ranking, no count of who did more, no chat and no message that blames.

## Kept on the server
- Only what is shared: first name, colour, object ids, the words written for a room, and lamp dates. Never the reader's voice, and never an uploaded chapter: only the sample books can be read together.
- The id in the link is random, 128 bits. Each person holds a secret in their browser and can change or delete only their own things. The person can leave and take everything of theirs with them.
- A reader alone keeps everything in the browser. Nothing is sent.

## Left out
Avatars, points, badges, leaderboards, live cursors, chat, walking in 3D, and pictures made by a model.

## Tests of whether it is worth having
1. A person alone, with no friends, wants to use it a second day.
2. Take the paper city away: the rooms, objects and walk must still help. If only the picture is liked, it is a gimmick.
3. Before any claim about memory is made: two parts of one book are read, one with rooms and one without. The next day each person writes down every idea they can. Count both and publish the numbers as they are, with the number of people.
