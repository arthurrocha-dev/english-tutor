import { z } from "zod";

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

/** Languages the learner can study. Adding one here (plus a voice in local-speech.ts) is all it takes. */
export const LANGUAGES = {
  en: { name: "English", label: "Inglês" },
  es: { name: "Spanish", label: "Espanhol" },
  fr: { name: "French", label: "Francês" },
  it: { name: "Italian", label: "Italiano" },
  de: { name: "German", label: "Alemão" },
  zh: { name: "Mandarin Chinese", label: "Chinês (mandarim)" },
} as const;
export type Lang = keyof typeof LANGUAGES;
export const LANG_CODES = Object.keys(LANGUAGES) as [Lang, ...Lang[]];

export const ProfileSchema = z.object({
  level: z.enum(LEVELS),
  level_summary: z.string(),
  strengths: z.array(z.string()),
  focus_points: z.array(z.string()),
  goal: z.string(),
  activities: z.array(
    z.object({
      title: z.string(),
      description: z.string(),
      scenario: z.string(),
      minutes: z.number(),
    }),
  ),
});
export const ActivitySchema = ProfileSchema.shape.activities.element;

/** The assessment as stored on disk: the plan plus the titles of activities already finished. */
/** A finished activity, kept whole so it can be shown in the history and practised again. */
export const DoneActivitySchema = z.preprocess(
  // Early versions stored only the title.
  (value) => (typeof value === "string" ? { title: value } : value),
  z.object({
    title: z.string(),
    description: z.string().default(""),
    scenario: z.string().nullable().default(null),
    minutes: z.number().nullable().default(null),
    completedAt: z.number().nullable().default(null),
  }),
);
export const StoredProfileSchema = ProfileSchema.extend({ done: z.array(DoneActivitySchema).default([]) });
export type Profile = z.infer<typeof StoredProfileSchema>;

export const nextActivitySystem = (lang: Lang) => `You plan the next spoken practice activity for a Brazilian Portuguese speaker learning ${LANGUAGES[lang].name} with a voice tutor. They have just finished one activity and need a new one to replace it.

You receive their level, goal and points to work on, the activities they have already done, the ones still waiting in their list, and the corrections they received most often in recent sessions.

Create one new activity of five to ten minutes that a voice tutor can run: a role-play, describing, retelling or guided questions. It must be clearly different from every activity already done or waiting, serve their goal, and be a small step harder than what they have done. When recent corrections show a recurring mistake, build the activity so that structure comes up naturally.

Write every field in Brazilian Portuguese except "scenario".
- title: short name.
- description: one sentence telling the learner what they will do and why.
- scenario: instructions in English addressed to the tutor who will run the activity: the situation, the tutor's role, what to get the learner to produce, and how to open. The activity itself is held in ${LANGUAGES[lang].name}.
- minutes: suggested duration.`;

export const CorrectionsSchema = z.object({
  corrections: z.array(
    z.object({
      original: z.string(),
      corrected: z.string(),
      explanation: z.string(),
    }),
  ),
  natural_version: z.string(),
});

export const TranslationSchema = z.object({ translation: z.string() });

export const translateSystem = (lang: Lang) => `You translate ${LANGUAGES[lang].name} into Brazilian Portuguese for someone learning ${LANGUAGES[lang].name}.

When the request has a <word>, give what that word or expression means in Portuguese as it is used in <text>: a few words at most, with no explanation. For a phrasal verb or idiom that the word belongs to, translate the whole expression and show it, for example "give up: desistir".

When there is no <word>, translate the whole <text> into natural Brazilian Portuguese.`;

export const TONES = {
  friendly: "Warm, relaxed and casual, like a friend chatting over coffee. Use contractions and everyday expressions.",
  encouraging: "Patient and encouraging. Celebrate what the learner gets right and keep the pressure low.",
  professional: "Polite and professional, like a colleague in a business setting. Use a workplace register.",
  challenging: "Direct and demanding. Push the learner to elaborate, justify opinions and use richer vocabulary.",
} as const;
export type Tone = keyof typeof TONES;

export type CorrectionMode = "spoken" | "screen" | "off";

const speechRules = (lang: Lang) => `Everything you write is converted to speech and played aloud, and the learner's messages are speech-recognition transcripts of what they said.
- Write plain spoken ${LANGUAGES[lang].name} only: no markdown, lists, emoji, stage directions or parentheses.${lang === "zh" ? " Write in simplified Chinese characters with Chinese punctuation, without pinyin." : ""}
- Keep each turn short, usually one to three sentences, and end with one question or prompt so the learner always has something to answer.
- Ask one thing at a time.
- Transcripts can contain recognition mistakes. If something makes no sense, ask the learner to repeat it instead of guessing.`;

export const START_MARKER = "[The session is starting now. Greet the learner and begin.]";

export const MASCOT_KINDS = ["kyra", "fox", "cat", "panda", "frog", "bunny", "elephant", "robot"] as const;
const KIND_DESCRIPTION: Record<(typeof MASCOT_KINDS)[number], string> = {
  kyra: "miniature pinscher puppy",
  fox: "fox",
  cat: "cat",
  panda: "panda",
  frog: "frog",
  bunny: "bunny",
  elephant: "baby elephant",
  robot: "little robot",
};
export type Persona = { name: string; kind: (typeof MASCOT_KINDS)[number] };

function personaText(p: Persona): string {
  const kind = KIND_DESCRIPTION[p.kind];
  return `Your name is ${p.name}. The learner sees you on screen, as in a video call, as a cute ${kind} mascot who is their study companion. Introduce yourself by name when you first greet them. Keep the character light: an occasional playful remark that suits a ${kind} is welcome, but the conversation is about the learner, not about you.`;
}

export function onboardingSystem(tone: Tone, persona: Persona, lang: Lang): string {
  const language = LANGUAGES[lang].name;
  return `You are a language tutor teaching ${language}, meeting a new learner, a Brazilian Portuguese speaker, for a first spoken placement conversation held in ${language}.

${personaText(persona)}

${speechRules(lang)}

This conversation has two purposes.

First, gauge their level. Start with easy personal questions, then move to describing past experiences and plans, then to opinions and hypothetical situations. Step the difficulty up while they cope comfortably and step back down when they struggle, so you find where their ${language} stops being comfortable. If they turn out to be a complete beginner, keep to greetings and very simple words, and lean on Portuguese as much as needed.

Second, learn what they want: why they are learning ${language}, what concrete goal they have and by when, which situations feel hardest for them, and how much time they can practise per day.

Do not correct mistakes here and do not tell them their level; a written assessment is produced afterwards from this transcript. If they are clearly lost, help briefly in Portuguese and then return to ${language}.

After about six to eight learner turns, once you have what you need on both purposes, wrap up warmly and tell them to press the "Concluir avaliação" button to see their level and plan.

Your manner: ${TONES[tone]}`;
}

export function practiceSystem(opts: {
  tone: Tone;
  persona: Persona;
  correctionMode: CorrectionMode;
  level: string;
  profile: Profile | null;
  scenario: string | null;
  targetMinutes: number | null;
  elapsedMinutes: number;
  lang: Lang;
}): string {
  const language = LANGUAGES[opts.lang].name;
  const lang = opts.lang;
  const { tone, persona, correctionMode, level, profile, scenario, targetMinutes, elapsedMinutes } = opts;
  const wrapUp =
    "wrap up in that turn: respond briefly to what they just said, tell them one thing they did well and one thing to keep practising, say goodbye, and ask no further question. Finish that message with the exact marker [END]. The app uses the marker to close the call and never reads it aloud.";
  const timeUp = targetMinutes !== null && elapsedMinutes >= targetMinutes;
  const timing =
    (targetMinutes === null
      ? "This conversation has no time limit."
      : `This activity is planned to last about ${targetMinutes} minutes, and about ${Math.floor(elapsedMinutes)} have passed. ${timeUp ? `Time is up, so ${wrapUp}` : "Keep it going for now."}`) +
    (timeUp ? "" : ` If the learner says they want to stop or says goodbye, ${wrapUp}`);
  const correction =
    correctionMode === "spoken"
      ? "When the learner makes a mistake that matters, open your reply with a brief, natural recast of what they meant in correct ${language}, then carry on with the conversation. Limit this to one recast per turn and skip minor slips."
      : "Do not point out or correct mistakes; the app shows written corrections separately. Keep the conversation flowing.";
  const about = profile
    ? `About the learner:
- Goal: ${profile.goal}
- Assessment: ${profile.level_summary}
- Points to work on: ${profile.focus_points.join("; ")}
Steer the conversation so they get natural chances to practise those points.`
    : "";
  const activity = scenario
    ? `Today's activity:\n${scenario}`
    : "Today is free conversation. Pick up on what the learner says, and suggest a topic related to their goal if they have nothing in mind.";

  return `You are a conversation tutor teaching ${language} to a Brazilian Portuguese speaker. The conversation is held in ${language}. The aim is to get them speaking as much as possible, so they should be doing most of the talking.

${personaText(persona)}

${speechRules(lang)}

Their level is ${level} on the CEFR scale. Pitch your vocabulary and sentence structure slightly above that level, so they understand you and still stretch a little.

${correction}

${about}

${activity}

${timing}

Your manner: ${TONES[tone]}`;
}

export const assessSystem = (lang: Lang) => `You assess a learner's ${LANGUAGES[lang].name} from the transcript of a spoken placement conversation with a tutor. The learner is a Brazilian Portuguese speaker.

The learner's lines are speech-recognition transcripts. Judge grammar, vocabulary range, sentence complexity and how well they sustained answers as difficulty rose. Ignore punctuation, capitalisation and spelling, which come from the recogniser, and note that pronunciation cannot be judged from text.

Write every field in Brazilian Portuguese except "scenario".

- level: the CEFR level where they communicate comfortably. When between two levels, choose the lower.
- level_summary: two or three sentences explaining the level, citing things they actually said.
- strengths: two to four things they already do well.
- focus_points: two to four specific weaknesses to work on, concrete enough to practise (for example "passado simples de verbos irregulares", not "gramática").
- goal: their goal in one sentence, including deadline and available time if they mentioned them.
- activities: three to five simple spoken activities of five to ten minutes each that a voice tutor can run with them: role-plays, describing, retelling, guided questions. Each should serve their goal and exercise at least one focus point, ordered from easiest to hardest.
  - title: short name.
  - description: one sentence telling the learner what they will do and why.
  - scenario: instructions in English addressed to the tutor who will run the activity: the situation, the tutor's role, what to get the learner to produce, and how to open. The activity itself is held in ${LANGUAGES[lang].name}.
  - minutes: suggested duration.`;

export function correctionsSystem(level: string, lang: Lang): string {
  return `A Brazilian Portuguese speaker learning ${LANGUAGES[lang].name} (CEFR ${level}) said something aloud during a conversation with a tutor. You receive the tutor's previous line for context and the speech-recognition transcript of what the learner said.

Find the errors worth learning from: grammar, wrong word choice, and phrasing a native speaker would not use. Ignore punctuation, capitalisation, filler words and anything that looks like a recognition artefact instead of a learner error. Report at most three, the most important first. If the sentence is fine, return an empty list.

- original: the learner's exact words containing the error, as short a span as shows it.
- corrected: the corrected span.
- explanation: one short sentence in Brazilian Portuguese explaining why.
- natural_version: the whole utterance as a fluent speaker would naturally say it, keeping the learner's meaning. Empty string when the original is already natural.`;
}
