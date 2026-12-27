import {
    MODEL,
    buildApiMessages,
    buildLadder,
    clampText,
    extractQuestions,
    fallbackQuestion,
    systemPrompt,
} from "./questions.js";
import { EXAMPLE } from "./example.js";

const API = "https://gen.pollinations.ai/v1/chat/completions";
const TOPICS = [
    "Why is the sky blue?",
    "What is a fraction?",
    "Why do we have seasons?",
    "What makes a source trustworthy?",
];

const $ = (id) => document.getElementById(id);
const widget = document.querySelector("polli-connect");
const key = () => (widget && widget.apiKey ? widget.apiKey : null);

const state = {
    phase: "start", // start | ask | conclusion | final | example
    topic: "",
    transcript: [],
    busy: false,
    error: null,
    failedPhase: null,
};

let lastConnected = null;

function isSession() {
    return state.phase !== "start";
}

function rungCount() {
    return state.transcript.filter((m) => m.role === "assistant").length;
}

// ---------- rendering ----------

function labelForUser(m) {
    if (m.kind === "starter") return "You \u00b7 starting point";
    if (m.kind === "conclusion") return "You \u00b7 your explanation";
    if (m.kind === "smaller") return "You";
    return "You";
}

function bubble(m) {
    const wrap = document.createElement("div");
    wrap.className = `msg ${m.role}`;
    if (m.kind) wrap.classList.add(`kind-${m.kind}`);
    if (m.label === "final") wrap.classList.add("is-final");

    const badge = document.createElement("span");
    badge.className = "badge";
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = m.role === "assistant" ? "?" : "\u2013";

    const col = document.createElement("div");
    col.className = "bubble-body";

    const who = document.createElement("span");
    who.className = "who";
    who.textContent =
        m.role === "assistant"
            ? m.label === "final"
                ? "Tutor \u00b7 test your answer"
                : "Tutor asks"
            : labelForUser(m);

    const say = document.createElement("p");
    say.className = "say";
    say.textContent = m.content;

    col.append(who, say);

    if (m.role === "assistant") {
        const meta = document.createElement("span");
        meta.className = "meta";
        if (m.fallback) {
            meta.textContent =
                "The model wrote no question, so the app asked a standard one.";
        } else if (m.dropped > 0) {
            meta.textContent = `Filtered in code: ${m.dropped} other sentence${
                m.dropped === 1 ? "" : "s"
            } removed. Only the question is shown.`;
        } else {
            meta.textContent = "Filtered in code: question only.";
        }
        col.append(meta);
    }

    wrap.append(badge, col);
    return wrap;
}

function renderChat() {
    const chat = $("chat");
    chat.textContent = "";
    if (!state.transcript.length) {
        const empty = document.createElement("p");
        empty.className = "empty";
        empty.textContent = "Your first rung is on its way.";
        chat.append(empty);
    }
    for (const m of state.transcript) chat.append(bubble(m));
    chat.scrollTop = chat.scrollHeight;
}

function ladderItem({ number, question, answer, answerLabel, kind, active }) {
    const li = document.createElement("li");
    li.className = "rung";
    if (kind) li.classList.add(`rung-${kind}`);
    if (active) li.classList.add("is-active");

    const mark = document.createElement("span");
    mark.className = "rung-no";
    mark.textContent = number === null ? "\u2022" : String(number);

    const body = document.createElement("div");
    body.className = "rung-body";

    if (question) {
        const q = document.createElement("p");
        q.className = "rung-q";
        q.textContent = question;
        body.append(q);
    }
    if (answer) {
        const a = document.createElement("p");
        a.className = "rung-a";
        const tag = document.createElement("span");
        tag.className = "rung-tag";
        tag.textContent = answerLabel;
        a.append(tag, document.createTextNode(answer));
        body.append(a);
    } else if (question) {
        const a = document.createElement("p");
        a.className = "rung-a rung-open";
        a.textContent = "No answer yet.";
        body.append(a);
    }

    li.append(mark, body);
    return li;
}

function renderLadder() {
    const list = $("ladder");
    list.textContent = "";
    const rungs = buildLadder(state.transcript);
    let step = 0;
    for (const rung of rungs) {
        if (rung.label === "starter") {
            list.append(
                ladderItem({
                    number: null,
                    question: null,
                    answer: rung.answer,
                    answerLabel: "Starting point: ",
                    kind: "start",
                }),
            );
            step = 0;
            continue;
        }
        if (rung.label === "conclusion") {
            list.append(
                ladderItem({
                    number: null,
                    question: null,
                    answer: rung.answer,
                    answerLabel: "Your explanation: ",
                    kind: "conclusion",
                }),
            );
        } else {
            step += 1;
            const pending = rung.answer === null && state.phase !== "example";
            list.append(
                ladderItem({
                    number: step,
                    question: rung.question,
                    answer: rung.answer,
                    answerLabel: "You: ",
                    kind: rung.label === "final" ? "final" : null,
                    active: pending,
                }),
            );
        }
    }
    const n = rungCount();
    $("rung-count").textContent = `${n} rung${n === 1 ? "" : "s"}`;
}

function statusLine(connected, example) {
    const status = $("status");
    status.textContent = "";
    status.classList.remove("is-error");

    if (example) {
        status.textContent =
            "Recorded example from the live model. Start your own climb to ask the tutor.";
        return;
    }
    if (state.busy) {
        status.textContent = "The tutor is thinking of a question\u2026";
        return;
    }
    if (state.error) {
        status.classList.add("is-error");
        const text = document.createElement("span");
        text.textContent = state.error + " ";
        status.append(text);
        if (state.failedPhase) {
            const retry = document.createElement("button");
            retry.type = "button";
            retry.className = "ghost small";
            retry.textContent = "Try again";
            retry.addEventListener("click", () => callTutor(state.failedPhase));
            status.append(retry);
        }
        return;
    }
    if (!connected) {
        status.textContent =
            "Connect with Pollinations above to keep going. Your own balance pays.";
        return;
    }
    if (state.phase === "final") {
        status.textContent =
            "The tutor asks one question to test your explanation. Answer it if you like, or start over.";
    }
}

function renderControls(connected, example) {
    const askPhase = state.phase === "ask" || state.phase === "final";
    const showComposer = askPhase && !example;
    $("answer-form").hidden = !showComposer;
    $("conclusion-form").hidden = !(state.phase === "conclusion" && !example);
    $("conclude-btn").hidden = example || state.phase === "conclusion" || rungCount() === 0;
    $("tools-example").hidden = !example;
    $("smaller").hidden = example;

    const lock = state.busy || !connected || example;
    $("answer").disabled = state.busy;
    $("smaller").disabled = lock;
    $("conclude-btn").disabled = lock;
    $("send").disabled = state.busy;
    $("answer").placeholder =
        state.phase === "final" ? "Answer the test question\u2026" : "Your answer\u2026";
    $("chat").setAttribute("aria-busy", String(state.busy));
    $("session").setAttribute("aria-busy", String(state.busy));

    statusLine(connected, example);
}

function render() {
    const session = isSession();
    $("start-panel").hidden = session;
    $("session").hidden = !session;

    const connected = Boolean(key());
    lastConnected = connected;
    $("start").disabled = state.busy || !connected;
    $("start-note").textContent = connected
        ? "Connected. Your own Pollinations balance pays for each question."
        : "Connect with Pollinations above to start. Your own balance pays for each question.";
    $("start-note").classList.toggle("is-on", connected);

    if (!session) return;

    const example = state.phase === "example";
    $("topic-tag").textContent = state.topic;
    renderChat();
    renderLadder();
    renderControls(connected, example);
}

// ---------- model ----------

async function requestQuestion(messages, temperature) {
    const response = await fetch(API, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            authorization: `Bearer ${key()}`,
        },
        body: JSON.stringify({
            model: MODEL,
            temperature,
            max_tokens: 80,
            messages,
        }),
    });
    if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.status = response.status;
        throw error;
    }
    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content ?? "";
    return extractQuestions(text, 1);
}

function errorText(error) {
    if (error && error.status === 401) {
        return "Pollinations did not accept the sign-in. Connect again, then try again.";
    }
    if (error && error.status === 429) {
        return "The model is busy (HTTP 429). Wait a moment, then try again.";
    }
    if (error && error.status) return `The tutor could not reply (${error.message}).`;
    return "No connection to Pollinations. Check your network, then try again.";
}

async function callTutor(phase) {
    if (state.busy) return;
    if (!key()) {
        state.error = "Connect with Pollinations now.";
        render();
        return;
    }
    state.busy = true;
    state.error = null;
    state.failedPhase = null;
    render();

    const system = systemPrompt({ topic: state.topic, phase });
    const messages = buildApiMessages({ system, transcript: state.transcript });

    try {
        let result = await requestQuestion(messages, 0.6);
        if (!result.questions.length) {
            const strict = messages.map((m, i) =>
                i === 0
                    ? {
                          ...m,
                          content:
                              m.content +
                              "\n\nReminder: your whole reply is ONE question, and nothing else.",
                      }
                    : m,
            );
            result = await requestQuestion(strict, 0.2);
        }
        const fallback = !result.questions.length;
        const question = fallback ? fallbackQuestion(rungCount()) : result.questions[0];
        state.transcript.push({
            role: "assistant",
            content: question,
            dropped: result.dropped,
            fallback,
            label: phase === "conclusion" ? "final" : "question",
        });
        state.phase = phase === "conclusion" ? "final" : "ask";
        if (state.phase === "ask") $("answer").placeholder = "Your answer\u2026";
    } catch (error) {
        state.error = errorText(error);
        state.failedPhase = phase;
    } finally {
        state.busy = false;
        render();
        if (state.phase !== "example") $("answer").focus({ preventScroll: true });
    }
}

// ---------- actions ----------

function startClimb() {
    if (!key()) {
        render();
        return;
    }
    if (state.busy) return;
    const topic = clampText($("topic").value, 120) || "Something new";
    const starter = clampText($("starter").value, 600) || "I don't know yet.";
    state.topic = topic;
    state.phase = "ask";
    state.error = null;
    state.failedPhase = null;
    state.transcript = [{ role: "user", kind: "starter", content: starter }];
    render();
    callTutor("ask");
}

function resetToStart() {
    state.phase = "start";
    state.topic = "";
    state.transcript = [];
    state.error = null;
    state.failedPhase = null;
    state.busy = false;
    render();
    $("topic").focus();
}

function startExample() {
    state.phase = "example";
    state.topic = EXAMPLE.topic;
    state.transcript = EXAMPLE.transcript.map((m) => ({ ...m }));
    state.error = null;
    state.failedPhase = null;
    render();
}

function sendAnswer() {
    if (state.busy) return;
    if (!key()) {
        render();
        return;
    }
    const text = clampText($("answer").value, 600);
    if (!text) return;
    $("answer").value = "";
    state.transcript.push({ role: "user", kind: "answer", content: text });
    render();
    callTutor("ask");
}

function askSmaller() {
    if (state.busy) return;
    if (!key()) {
        render();
        return;
    }
    state.transcript.push({
        role: "user",
        kind: "smaller",
        content: "Ask me a smaller question.",
        api:
            "Ask me a smaller question, please.\n\n" +
            "[App note: the learner tapped the Smaller question button. Ask one easier, narrower question that breaks the idea into a simpler step.]",
    });
    render();
    callTutor("smaller");
}

function openConclusion() {
    state.phase = "conclusion";
    render();
    $("conclusion-text").focus();
}

function submitConclusion() {
    if (state.busy) return;
    const text = clampText($("conclusion-text").value, 600);
    if (!text) return;
    $("conclusion-text").value = "";
    state.transcript.push({
        role: "user",
        kind: "conclusion",
        content: text,
        api:
            text +
            "\n\n[App note: this is the learner's own explanation. Ask ONE question that helps them test it. Do not judge it or say whether it is right.]",
    });
    render();
    callTutor("conclusion");
}

// ---------- events ----------

function initTopics() {
    const holder = $("topic-chips");
    for (const t of TOPICS) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "chip";
        b.textContent = t;
        b.addEventListener("click", () => {
            $("topic").value = t;
            $("starter").focus();
        });
        holder.append(b);
    }
}

$("start-form").addEventListener("submit", (event) => {
    event.preventDefault();
    startClimb();
});
$("answer-form").addEventListener("submit", (event) => {
    event.preventDefault();
    sendAnswer();
});
$("smaller").addEventListener("click", askSmaller);
$("conclude-btn").addEventListener("click", openConclusion);
$("conclusion-cancel").addEventListener("click", () => {
    state.phase = "ask";
    render();
    $("answer").focus();
});
$("conclusion-form").addEventListener("submit", (event) => {
    event.preventDefault();
    submitConclusion();
});
$("restart").addEventListener("click", resetToStart);
$("example-btn").addEventListener("click", startExample);

initTopics();
if (new URLSearchParams(location.search).has("example")) startExample();
render();
setInterval(() => {
    const connected = Boolean(key());
    if (connected !== lastConnected) render();
}, 800);
