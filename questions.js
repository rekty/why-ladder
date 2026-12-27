// Pure helpers for Why Ladder. No DOM, no network: shared by app.js and the tests.

export const MODEL = "openai/gpt-5.4-nano";

const EDGE_QUOTES = /^["'\u201c\u201d\u2018\u2019\s]+|["'\u201c\u201d\u2018\u2019\s]+$/g;
const LABEL = /^(?:\*\*|__)?(?:Q\d*|Question|Tutor|Ask)\s*\d*\s*[:\-\u2013\u2014]\s*(?:\*\*|__)?\s*/i;

function cleanLine(line) {
    let s = String(line).replace(/[*_`#]+/g, "");
    s = s.replace(/^\s*(?:[-\u2022>]+\s*|\d+[.)]\s*)+/, "");
    s = s.replace(LABEL, "");
    return s.replace(/\s+/g, " ").trim();
}

// Split model output into single sentences. Newlines, question marks,
// exclamation marks and full stops (before a capital or quote) start a new one.
export function splitSentences(text) {
    const norm = String(text ?? "")
        .replace(/\r/g, "")
        .replace(/\n+/g, "\n");
    const out = [];
    for (const line of norm.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const pieces = trimmed.split(/(?<=[?!])\s+|(?<=\.)\s+(?=[A-Z"\u201c'(])/);
        for (const piece of pieces) {
            const s = cleanLine(piece);
            if (s) out.push(s);
        }
    }
    return out;
}

// Keep only sentences that end with "?". Everything else is dropped, so the
// tutor can never show a statement, an answer, a hint or praise.
// Returns { questions, dropped } where dropped counts the sentences removed.
export function extractQuestions(text, max = 1) {
    const segments = splitSentences(text);
    const seen = new Set();
    const questions = [];
    let dropped = 0;
    for (const raw of segments) {
        const s = raw.replace(EDGE_QUOTES, "");
        if (s.endsWith("?") && /[A-Za-z]/.test(s)) {
            const k = s.toLowerCase();
            if (seen.has(k)) {
                dropped += 1;
                continue;
            }
            seen.add(k);
            if (questions.length < max) questions.push(s);
            else dropped += 1;
        } else {
            dropped += 1;
        }
    }
    return { questions, dropped };
}

export function clampText(text, max = 600) {
    const s = String(text ?? "")
        .replace(/\s+/g, " ")
        .trim();
    return s.length > max ? s.slice(0, max) : s;
}

export const FALLBACK_QUESTIONS = [
    "What do you already know for sure about this?",
    "Which part of your answer feels least certain to you?",
    "What would you test first to check that idea?",
    "What would change your mind about this?",
    "How would you explain this to a younger friend?",
    "What made you think of that?",
];

export function fallbackQuestion(index = 0) {
    const n = Number.isInteger(index) ? index : 0;
    return FALLBACK_QUESTIONS[Math.abs(n) % FALLBACK_QUESTIONS.length];
}

const PHASE_TEXT = {
    ask: "Ask the next question that moves the learner one step forward.",
    smaller:
        "The learner tapped 'Smaller question'. Ask one easier, narrower question that breaks the idea into a simpler step.",
    conclusion:
        "The learner just wrote their own explanation. Ask ONE question that helps them test that explanation. Do not judge it or say whether it is right.",
};

export function systemPrompt({ topic, phase = "ask" }) {
    const phaseText = PHASE_TEXT[phase] || PHASE_TEXT.ask;
    return [
        'You are the tutor in "Why Ladder", a browser app where a learner climbs toward understanding one question at a time.',
        "You teach ONLY by asking questions. You never explain anything yourself.",
        "",
        "HARD RULES:",
        "- Reply with exactly ONE short question, 18 words or fewer, ending with a question mark.",
        "- Never state facts, definitions, explanations, answers, hints, praise or judgements.",
        "- Never answer a question the learner asks you. Reply with a question that helps them find out for themselves.",
        "- Build directly on the learner's last message and use their own words.",
        "- Ask about one idea only. Do not put several questions in one message.",
        "- Plain text only: no markdown, no bullets, no labels like \"Question:\".",
        "- If the learner says they do not know, ask a smaller question about something they can observe or already know.",
        "- Never invent facts about the learner.",
        "",
        `TOPIC: ${topic || "a topic the learner chooses"}`,
        "",
        `NOW: ${phaseText}`,
    ].join("\n");
}

// Build the chat-completions message list: one system message, then the last
// `maxTurns` transcript entries. A user entry may carry `api` text that differs
// from what is shown on screen (hidden app notes for the model).
export function buildApiMessages({ system, transcript, maxTurns = 12 }) {
    const turns = (transcript || []).filter((m) => m.role === "user" || m.role === "assistant");
    const kept = turns.slice(-maxTurns);
    return [
        { role: "system", content: system },
        ...kept.map((m) => ({ role: m.role, content: m.api || m.content })),
    ];
}

// Group the transcript into ladder rungs: each tutor question, with the
// learner's next answer when there is one. A learner answer given before any
// question (the starting point) or an explanation with no open question
// becomes its own rung with `question: null`.
export function buildLadder(transcript) {
    const rungs = [];
    for (const m of transcript || []) {
        if (m.role === "assistant") {
            rungs.push({ question: m.content, answer: null, label: m.label || "question" });
        } else if (m.role === "user") {
            if (m.kind === "starter") {
                rungs.push({ question: null, answer: m.content, label: "starter" });
            } else if (m.kind === "answer") {
                const last = rungs[rungs.length - 1];
                if (last && last.question !== null && last.answer === null) last.answer = m.content;
                else rungs.push({ question: null, answer: m.content, label: "starter" });
            } else if (m.kind === "conclusion") {
                rungs.push({ question: null, answer: m.content, label: "conclusion" });
            }
        }
    }
    return rungs;
}
