[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

# Why Ladder

A Socratic tutor that only asks questions. The learner names a topic and what they think so far. The tutor asks one question per turn, and the app filters every reply down to a single question before it reaches the screen. The learner never gets a statement, a hint or an answer from the tutor, so the thinking stays theirs.

Built for [Pollinations quest #23941](https://github.com/pollinations/pollinations/issues/23941).

## Live

https://rekty.github.io/why-ladder/

## How it works

- **Start:** the learner writes a topic and their starting guess. Example topics are offered as chips. Nothing is required beyond a connected account.
- **One question per turn:** each tutor reply comes from `openai/gpt-5.4-nano` (a quest-credit model, `paid_only: false`) through `POST https://gen.pollinations.ai/v1/chat/completions`. The system prompt says to answer with one short question only.
- **The question-only rule is enforced in code, not only in the prompt.** `extractQuestions()` in `questions.js` splits the model output into sentences and keeps only sentences that end with `?`. Statements, hints, praise and answers are dropped, and the card under each question states how many sentences were removed. If the model writes no question at all, the app asks once more with a stricter reminder, then falls back to a fixed standard question and says so.
- **Smaller question:** the learner can ask for an easier, narrower question. This is still a question, never a hint; the model gets a hidden app note for that turn.
- **I think I get it:** the learner writes the explanation in their own words. The tutor does not judge it; it asks one question that helps the learner test it.
- **Your ladder:** a side panel collects the learner's own answers under each question, so the climb is visible. The ladder is built from the transcript by `buildLadder()`.
- **Sign-in and payment:** visitors sign in with the [Pollinations Pay](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_POLLEN.md) drop-in (`@pollinations/ui` `connect.js`, `<polli-connect models="text">`) and spend their own balance. The app never asks for or stores an API key.
- **No storage:** the topic, questions and answers live in page memory only. Nothing is sent anywhere except Pollinations. Reloading the page clears the session.
- **Recorded example:** "See a recorded example" replays a transcript recorded from the live model so a visitor can see the flow before signing in. The transcript is static and clearly labelled as an example.

## Tests

```bash
node --test
```

Covers `questions.js`: question extraction from mixed output, markdown and labels, limits and duplicates, the fallback question, the system prompt, message building and the ladder.

## Run locally

Static files. No build step. Serve the folder:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` and connect with Pollinations.

## Files

```
index.html              layout
app.js                  session flow, Pollinations call, rendering
questions.js            pure helpers: question filter, prompt, messages, ladder
example.js              recorded example transcript
style.css               responsive visual design
test/questions.test.mjs tests for questions.js
```
