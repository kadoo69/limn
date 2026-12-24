# Shelf check

**Not run yet.** No belief has been sent through `POST /api/answer` with the new books, so there is no evidence about how well the shelf answers.

To run it, start the app with a Sarvam key and then:

```bash
node scripts/shelf-check.mjs http://localhost:3203
```

It asks 40 beliefs (English, Hindi, Hinglish, and 8 that no book speaks to) and prints a table with an empty verdict column, to be filled in by reading each answer. It uses the whole answer limit of one address for ten minutes and 80 Prism calls.

Known before running: the shelf now holds about 160 ideas, below the 254 that one Prism choice can take.
