import test from "node:test";
import assert from "node:assert/strict";
import {
    FALLBACK_QUESTIONS,
    buildApiMessages,
    buildLadder,
    clampText,
    extractQuestions,
    fallbackQuestion,
    splitSentences,
    systemPrompt,
} from "../questions.js";

test("extractQuestions keeps a single question from mixed output", () => {
    const out = extractQuestions(
        "Good point. A clear sky looks blue because air scatters short wavelengths. What tells you the colour comes from the air itself and not from the sky?",
        1,
    );
    assert.deepEqual(out.questions, [
        "What tells you the colour comes from the air itself and not from the sky?",
    ]);
    assert.equal(out.dropped, 2);
});

test("extractQuestions drops statements, labels, bullets and markdown", () => {
    const out = extractQuestions(
        '**Question:** - Sure! **Why** do you think that?\nAlso, here is a fact. "What would change your mind?"',
        1,
    );
    assert.deepEqual(out.questions, ["Why do you think that?"]);
    assert.equal(out.dropped, 3);
});

test("extractQuestions returns nothing when the model gives no question", () => {
    const out = extractQuestions("The answer is 42 because of reasons.");
    assert.deepEqual(out.questions, []);
    assert.equal(out.dropped, 1);
});

test("extractQuestions never returns more than max and removes duplicates", () => {
    const out = extractQuestions("Why is that? Why is that? What next? And then?");
    assert.deepEqual(out.questions, ["Why is that?"]);
    assert.equal(out.dropped, 3);
    const two = extractQuestions("Why is that? What next?", 2);
    assert.deepEqual(two.questions, ["Why is that?", "What next?"]);
});

test("extractQuestions ignores text without letters", () => {
    assert.deepEqual(extractQuestions("??? !!").questions, []);
});

test("splitSentences handles newlines and full stops", () => {
    assert.deepEqual(splitSentences("One line. Next line? Second part. Last one after dot."), [
        "One line.",
        "Next line?",
        "Second part.",
        "Last one after dot.",
    ]);
});

test("clampText collapses spaces and cuts at the limit", () => {
    assert.equal(clampText("  a   b\n c  ", 50), "a b c");
    assert.equal(clampText("abcdef", 3), "abc");
    assert.equal(clampText(null), "");
});

test("fallbackQuestion is deterministic and always a question", () => {
    for (let i = 0; i < FALLBACK_QUESTIONS.length + 2; i += 1) {
        const q = fallbackQuestion(i);
        assert.ok(q.endsWith("?"));
    }
    assert.equal(fallbackQuestion(0), fallbackQuestion(FALLBACK_QUESTIONS.length));
    assert.equal(fallbackQuestion("bad"), FALLBACK_QUESTIONS[0]);
});

test("systemPrompt carries the topic, the phase and the question-only rules", () => {
    const ask = systemPrompt({ topic: "Why is the sky blue?" });
    assert.match(ask, /TOPIC: Why is the sky blue\?/);
    assert.match(ask, /exactly ONE short question/);
    assert.match(ask, /Never state facts/);
    assert.match(ask, /Ask the next question/);
    const conclusion = systemPrompt({ topic: "Fractions", phase: "conclusion" });
    assert.match(conclusion, /wrote their own explanation/);
    assert.match(conclusion, /Do not judge it/);
    const smaller = systemPrompt({ topic: "Fractions", phase: "smaller" });
    assert.match(smaller, /easier, narrower question/);
    assert.match(systemPrompt({ topic: "Fractions", phase: "unknown" }), /Ask the next question/);
});

test("buildApiMessages puts the system prompt first and keeps the last turns", () => {
    const transcript = [
        { role: "user", kind: "starter", content: "I think air is blue" },
        { role: "assistant", content: "What made you think of that?" },
        { role: "user", kind: "answer", content: "Because of the sea" },
        { role: "assistant", content: "What else could it be?" },
        { role: "user", kind: "answer", content: "Sunlight?" },
        { role: "user", kind: "smaller", content: "Ask me a smaller question.", api: "Ask me a smaller question, please." },
    ];
    const messages = buildApiMessages({ system: "SYS", transcript, maxTurns: 3 });
    assert.equal(messages[0].role, "system");
    assert.equal(messages[0].content, "SYS");
    assert.equal(messages.length, 4);
    assert.equal(messages[1].content, "What else could it be?");
    assert.equal(messages[2].content, "Sunlight?");
    assert.equal(messages[3].content, "Ask me a smaller question, please.");
});

test("buildApiMessages ignores unknown roles and empty transcripts", () => {
    const messages = buildApiMessages({
        system: "SYS",
        transcript: [{ role: "tool", content: "x" }],
    });
    assert.equal(messages.length, 1);
    assert.equal(messages[0].role, "system");
});

test("buildLadder pairs questions with answers", () => {
    const rungs = buildLadder([
        { role: "user", kind: "starter", content: "My guess" },
        { role: "assistant", content: "Q1?" },
        { role: "user", kind: "answer", content: "A1" },
        { role: "assistant", content: "Q2?" },
        { role: "user", kind: "smaller", content: "Ask me a smaller question." },
        { role: "assistant", content: "Q3?" },
        { role: "user", kind: "answer", content: "A3" },
    ]);
    assert.deepEqual(rungs, [
        { question: null, answer: "My guess", label: "starter" },
        { question: "Q1?", answer: "A1", label: "question" },
        { question: "Q2?", answer: null, label: "question" },
        { question: "Q3?", answer: "A3", label: "question" },
    ]);
});

test("buildLadder keeps a conclusion as its own entry", () => {
    const rungs = buildLadder([
        { role: "assistant", content: "Q1?" },
        { role: "user", kind: "answer", content: "A1" },
        { role: "user", kind: "conclusion", content: "My explanation" },
        { role: "assistant", content: "Test?", label: "final" },
    ]);
    assert.deepEqual(rungs, [
        { question: "Q1?", answer: "A1", label: "question" },
        { question: null, answer: "My explanation", label: "conclusion" },
        { question: "Test?", answer: null, label: "final" },
    ]);
});
