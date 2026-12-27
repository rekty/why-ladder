// Example session recorded from the live model by scripts/record-example.mjs.
// The learner lines are scripted; every tutor line is a real openai/gpt-5.4-nano reply,
// cut down with extractQuestions() the same way the app does it.
export const EXAMPLE = {
    "topic": "Why is the sky blue?",
    "transcript": [
        {
            "role": "user",
            "kind": "starter",
            "content": "I think the sky is blue because it reflects the sea."
        },
        {
            "role": "assistant",
            "content": "What do you notice about the sky’s color when there’s no sea nearby?",
            "dropped": 0,
            "fallback": false,
            "label": "question"
        },
        {
            "role": "user",
            "kind": "answer",
            "content": "Because the sea is blue and it sits right under the sky, so the sky copies it."
        },
        {
            "role": "assistant",
            "content": "When there’s no sea nearby, what color do you still see the sky, and where is it coming from?",
            "dropped": 0,
            "fallback": false,
            "label": "question"
        },
        {
            "role": "user",
            "kind": "answer",
            "content": "Okay, maybe it is not the sea. I guess sunlight hits things. Could air change the light?"
        },
        {
            "role": "assistant",
            "content": "What happens to sunlight’s color after passing through air that’s clear versus smoky or dusty?",
            "dropped": 0,
            "fallback": false,
            "label": "question"
        },
        {
            "role": "user",
            "kind": "answer",
            "content": "Small bits in the air could scatter blue light more than red light."
        },
        {
            "role": "user",
            "kind": "conclusion",
            "content": "Sunlight is made of many colours. Air molecules scatter the shorter blue light in every direction much more than the red light, so the sky looks blue wherever we look.",
            "api": "Sunlight is made of many colours. Air molecules scatter the shorter blue light in every direction much more than the red light, so the sky looks blue wherever we look.\n\n[App note: this is the learner's own explanation. Ask ONE question that helps them test it. Do not judge it or say whether it is right.]"
        },
        {
            "role": "assistant",
            "content": "If you look toward the Sun at sunrise, do you still see blue, or something different, and where exactly?",
            "dropped": 0,
            "fallback": false,
            "label": "final"
        }
    ]
};
