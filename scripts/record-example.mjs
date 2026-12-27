// Records example.js from the live model through the polli CLI (signed in as rekty).
// Dev script only: the app never calls it.
// Usage: node scripts/record-example.mjs
import { spawnSync } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import {
    MODEL,
    clampText,
    extractQuestions,
    fallbackQuestion,
    systemPrompt,
} from "../questions.js";

const CLI_BIN = join(
    homedir(),
    "AppData",
    "Roaming",
    "npm",
    "node_modules",
    "@pollinations",
    "cli",
    "bin",
    "polli.js",
);

const TOPIC = "Why is the sky blue?";
const LEARNER = [
    "I think the sky is blue because it reflects the sea.",
    "Because the sea is blue and it sits right under the sky, so the sky copies it.",
    "Okay, maybe it is not the sea. I guess sunlight hits things. Could air change the light?",
    "Small bits in the air could scatter blue light more than red light.",
];
const CONCLUSION =
    "Sunlight is made of many colours. Air molecules scatter the shorter blue light in every direction much more than the red light, so the sky looks blue wherever we look.";

const transcript = [{ role: "user", kind: "starter", content: clampText(LEARNER[0]) }];

function promptText() {
    const lines = [];
    for (const m of transcript) {
        if (m.role === "assistant") lines.push(`Tutor: ${m.content}`);
        else lines.push(`Learner: ${m.api || m.content}`);
    }
    return lines.join("\n") + "\nTutor:";
}

function askCli(system, temperature) {
    const result = spawnSync(
        process.execPath,
        [
            CLI_BIN,
            "gen",
            "text",
            "--model",
            MODEL,
            "--system",
            system,
            "--temperature",
            String(temperature),
            "--max-tokens",
            "80",
            "--no-stream",
        ],
        { input: promptText(), encoding: "utf8", timeout: 90000 },
    );
    if (result.status !== 0) {
        throw new Error(`polli gen text failed: ${result.stderr || result.stdout}`);
    }
    return (result.stdout || "").trim();
}

function ask(phase, strict) {
    const system =
        systemPrompt({ topic: TOPIC, phase }) +
        (strict ? "\n\nReminder: your whole reply is ONE question, and nothing else." : "");
    const text = askCli(system, strict ? 0.2 : 0.6);
    console.log(`[${phase}${strict ? " strict" : ""}] raw: ${JSON.stringify(text)}`);
    return extractQuestions(text, 1);
}

let rungs = 0;
for (let i = 0; i < 3; i += 1) {
    let result = ask("ask", false);
    if (!result.questions.length) result = ask("ask", true);
    const question = result.questions[0] || fallbackQuestion(rungs);
    transcript.push({
        role: "assistant",
        content: question,
        dropped: result.dropped,
        fallback: !result.questions.length,
        label: "question",
    });
    rungs += 1;
    transcript.push({ role: "user", kind: "answer", content: clampText(LEARNER[i + 1]) });
}

transcript.push({
    role: "user",
    kind: "conclusion",
    content: clampText(CONCLUSION),
    api:
        clampText(CONCLUSION) +
        "\n\n[App note: this is the learner's own explanation. Ask ONE question that helps them test it. Do not judge it or say whether it is right.]",
});
let last = ask("conclusion", false);
if (!last.questions.length) last = ask("conclusion", true);
transcript.push({
    role: "assistant",
    content: last.questions[0] || fallbackQuestion(rungs),
    dropped: last.dropped,
    fallback: !last.questions.length,
    label: "final",
});

const body = `// Example session recorded from the live model by scripts/record-example.mjs.
// The learner lines are scripted; every tutor line is a real ${MODEL} reply,
// cut down with extractQuestions() the same way the app does it.
export const EXAMPLE = ${JSON.stringify({ topic: TOPIC, transcript }, null, 4)};
`;
await writeFile(new URL("../example.js", import.meta.url), body);
console.log(`wrote example.js (${transcript.length} entries)`);
