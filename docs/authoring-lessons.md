# Writing a basics lesson

A lesson for "Start from the basics" is one JSON file in `app/src/content/basics/`, named after its id (`seats-and-order.json` holds the lesson with id `seats-and-order`). `index.json` in the same folder lists the lessons in ladder order. The checker refuses a file that breaks any rule below, and says which step or question and which field.

The format lives in three places that change together: `schema/lesson.types.ts` (the types), `schema/validate-lesson.ts` (the checker) and `schema/lesson.schema.json` (for editors).

## Copy rules

Write plain text for a player. No em dashes, no double hyphens used as a dash. Steps hold up to 700 characters of text, a heading and an ask hold a line. The checker enforces the dash rule and the lengths.

## A lesson

```json
{
  "id": "seats-and-order",
  "title": "Seats and who acts when",
  "idea": "Who acts first, and when.",
  "minutes": 4,
  "truth": "rules",
  "needs": [],
  "steps": [],
  "questions": { "ask": 4, "pool": [] }
}
```

- `truth` is how sure the lesson is: `rules`, `exact` or `solver`.
- `needs` lists ids of lessons to pass first. Each must come earlier in the ladder.
- `steps`: 4 to 6 steps, shown in order. Each has a `heading` and `text`.
- `questions.pool` holds the questions, and `questions.ask` is how many are drawn from it (1 to 10, and not more than the pool holds). A question answered wrong comes back at the end.
- A question can set `formats` (`["6max"]`, `["9max"]`) to be asked at some table sizes only.

## Tables

A table is the seat table the player sees. Steps and questions that show one give a `table`:

| Field | Meaning |
| --- | --- |
| `format` | `player` (the size the player uses), `6max` or `9max` |
| `show` | any of `dealer` (the D marker), `blinds` (blinds and the pot), `shares` (raise share of each seat, from the real chart), `legend` (a list of seat names) |
| `hero` | the seat the player is in, marked "You". Seats before it are drawn folded |
| `inHand` | seats still in the hand. The rest are folded. `hero` must be one of them |
| `named` | seats that print their short name (UTG, BTN). Others show "?" and are described by their place compared with the D marker. Needs `dealer` in `show` when only some are named. Default is all seats |
| `namedOnRight` | seats named once a `table-tap` step is answered right |
| `board` | a list of 3 to 5 cards such as `["Qs","7d","2c"]`. On a `table-order` step they appear after Play |

On a tap whose answer is a named seat, that seat must not be in `named`, or the table gives the answer away. The checker refuses it. A seat's accessible name also never says whether it is the answer.

The blinds and shares of a tap step or question are held back until it is answered.

## Grids

A step or question that shows the hand grid may give a `grid`:

```json
"grid": { "seat": "player", "seatSwitch": true }
```

`seat` is a seat, or `player`, the seat last used on Learn (the cutoff if there is none). With no `grid` the grid is plain, with no colours. With one it draws the real chart in two colours with the close dot. `seatSwitch` adds a seat selector. Charts are the 2.5 big blind opening charts.

## Step kinds

### text

Reads only. It may carry a `table` or a `grid`, not both. With a `grid` the player can tap any hand and read what the chart does with it.

```json
{ "kind": "text", "heading": "Red and dark", "text": "Red is raise and dark is fold.", "grid": { "seat": "player" } }
```

A text step may also carry a `link`, shown under its words. It names a place in the app, and the app sets the link's words and address, so a lesson never holds a URL. The only place so far is `about-charts`, which opens the About page at "About these charts". Name the place in the text as well, so the sentence still reads right without the link.

```json
{ "kind": "text", "heading": "What a chart does not cover", "text": "... About these charts, on the About page, explains how they were made.", "link": "about-charts" }
```

### table-tap

Tap a seat. A wrong tap says "Not that one. Try again." and the player tries again.

```json
{
  "kind": "table-tap", "heading": "The button", "text": "One seat has the D marker.",
  "ask": "Tap the button.",
  "table": { "format": "player", "show": ["dealer"], "named": [], "namedOnRight": ["BTN"] },
  "answer": { "seat": "BTN" },
  "onRight": "That is the button."
}
```

### table-order

Press Play and the seats are numbered in the order they act. With reduced motion the numbers appear at once. `order` is `preflop` or `postflop`.

```json
{
  "kind": "table-order", "heading": "Order of play", "text": "The seat after the big blind acts first.",
  "ask": "Press Play to watch the order.",
  "table": { "format": "player", "show": ["dealer", "blinds", "legend"] },
  "order": "preflop"
}
```

### grid-find

Find named hands one after the other, or any hand of a kind. A kind is `pair`, `suited`, `offsuit`, `mixed` (drawn part red, raised more than 5% and less than 95%) or `close` (carries the white close dot). `mixed` and `close` read the chart, so they need a `grid` with a `seat`.

```json
{
  "kind": "grid-find", "heading": "Part red", "text": "A part red cell is a mix.",
  "ask": "Tap a part red cell.",
  "grid": { "seat": "CO" },
  "answer": { "pick": "mixed" },
  "onRight": "That hand is a mix."
}
```

Named hands: `"answer": { "hands": ["AKs", "77", "T9o"] }`, up to 5, found in that order.

### grid-read

A hand is dealt, shown as two cards and ringed on the chart of the seat. The player says raise or fold. Only hands the chart is sure about are dealt (see "How answers are computed").

```json
{
  "kind": "grid-read", "heading": "Read the chart", "text": "Red is raise and dark is fold.",
  "ask": "Does the button raise or fold this hand?",
  "answer": { "chart": "raiseOrFold", "seat": "BTN" },
  "onRight": "That is what the chart says."
}
```

### choice

Pick one option. It may carry a `table` to look at.

```json
{
  "kind": "choice", "heading": "Count the seats", "text": "Count the seats still to act.",
  "ask": "You are in the cutoff. How many players are still to act?",
  "options": ["2", "3", "4"],
  "answer": { "rule": "playersToAct", "seat": "CO" },
  "onRight": "Three: the button and both blinds."
}
```

## Questions

A question has `ask`, `why` (shown after a wrong answer), optional `formats`, and a `kind`: `table-tap`, `grid-find`, `grid-read` or `choice`. It takes the same `table`, `grid` and `answer` as the step of that kind, but has no `onRight`. The player gives one answer.

```json
{ "kind": "table-tap", "ask": "Tap the seat that acts first before the flop.",
  "answer": { "rule": "firstToAct", "street": "preflop" },
  "why": "Under the gun acts first before the flop." }
```

A tap question whose answer is a seat needs a table with `named: []` or a list that leaves the answer out.

## How answers are computed

Wherever a rule exists, the answer is computed and never typed.

- Seat answers: `{ "rule": "firstToAct" | "lastToAct", "street": ... }` and `{ "rule": "nextButton" }` come from the seat rules in `app/src/lib/seat-rules.ts`, at the table size the player sees. `{ "seat": "BTN" }` is a typed seat, checked to exist at every size the content is shown at.
- Choice counts: `{ "rule": "playersToAct", "seat": "CO" }` is right for the option whose text is the computed number, at every size. The checker confirms one option matches.
- Hands of a kind come from the hand's name (pair, suited, offsuit) or from the chart (`mixed`, `close`).
- Raise or fold: the hand is drawn at run time from hands the loaded chart raises 99.5% of the time or more, or 0.5% or less, and that are not marked close. A close hand or a mix is never dealt, so the answer cannot disagree with the grid. `schema/chart-hands.ts` holds this rule, and both the widget and the checker use it.
- Hand-typed answers: `{ "key": 1 }` on a `choice` is the index of the right option. It is the only typed answer for a choice. `npm run validate:content -- --keys` lists every one for review.

The checker also counts hands on the real charts of every seat and table size a question can be asked at. A raise-or-fold question needs at least 5 clear raises and 5 clear folds on its chart. A `mixed` or `close` pick needs 1 hand of that kind. A chart with fewer fails the check, so the app can never run out of hands.

The six-seat and nine-seat charts are both solved, so both are counted. A chart set that lands as a placeholder later is skipped by the count, and the check says so. A production build will not teach from a placeholder chart: the widget shows a skip instead.

## Checking a lesson

Run these in `app/`:

```
npm run validate:content            # every lesson file and index.json
npm run validate:content -- --keys  # also list the hand-typed key answers
npm run validate:content:release    # the release gate: also refuses a kind with no widget yet
```

`npm run build` runs the release gate first. The unit tests in `app/tests/lesson-validator.test.ts` pin the rules, and the fixture lessons in `app/tests/fixtures/basics/` show every kind: `fixture-lesson.json` (one of each), `seats-shape.json` and `chart-shape.json` (the shapes of lessons 1 and 2). In development, set `sessionStorage['opengto.dev.fixtures']` to `lesson` to open them under `#/basics/<id>`.

## Adding a kind

Add the kind to `schema/lesson.types.ts`, the checker and the JSON schema. Add its widget to `app/src/components/lesson/widgets.ts`. Then add it to `READY_STEP_KINDS` or `READY_QUESTION_KINDS` in the same change. A unit test keeps those lists equal to the registry.
