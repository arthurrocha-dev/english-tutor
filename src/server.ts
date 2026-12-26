import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Anthropic from "@anthropic-ai/sdk";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { stream } from "hono/streaming";
import { z } from "zod";
import {
  ActivitySchema,
  LANG_CODES,
  LANGUAGES,
  assessSystem,
  nextActivitySystem,
  translateSystem,
  type Lang,
  StoredProfileSchema,
  CorrectionsSchema,
  LEVELS,
  MASCOT_KINDS,
  ProfileSchema,
  START_MARKER,
  TONES,
  TranslationSchema,
  correctionsSystem,
  onboardingSystem,
  practiceSystem,
  type Profile,
} from "./prompts.ts";
import { LlmError, backend, streamReply, structured } from "./llm.ts";
import { LOCAL_VOICES, STT_SAMPLE_RATE, isLocalVoice, localSpeak, localTranscribe, warmUpLocalSpeech } from "./local-speech.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
try {
  process.loadEnvFile(path.join(root, ".env"));
} catch {
  // no .env file: credentials come from the environment
}

const MODEL = process.env.TUTOR_MODEL ?? "claude-opus-5-5";
const PORT = Number(process.env.PORT ?? 5177);
const EL = "https://api.elevenlabs.io";
// Each study language has its own assessment and plan. English keeps the original file name.
const profilePath = (lang: Lang) => path.join(root, "data", lang === "en" ? "profile.json" : `profile-${lang}.json`);
const LangSchema = z.enum(LANG_CODES).default("en");
const SESSIONS_PATH = path.join(root, "data", "sessions.json");

class UpstreamError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function elevenKey(): string {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new UpstreamError(503, "ELEVENLABS_API_KEY não está configurada no arquivo .env");
  return key;
}

async function eleven(pathname: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(EL + pathname, {
    ...init,
    headers: { ...(init.headers as Record<string, string> | undefined), "xi-api-key": elevenKey() },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new UpstreamError(502, `ElevenLabs respondeu ${res.status}: ${body.slice(0, 300)}`);
  }
  return res;
}

async function saveProfile(lang: Lang, profile: Profile): Promise<void> {
  await mkdir(path.dirname(profilePath(lang)), { recursive: true });
  await writeFile(profilePath(lang), JSON.stringify(profile, null, 2));
}

async function loadProfile(lang: Lang): Promise<Profile | null> {
  try {
    return StoredProfileSchema.parse(JSON.parse(await readFile(profilePath(lang), "utf8")));
  } catch {
    return null;
  }
}

function describeError(err: unknown): { status: number; message: string } {
  if (err instanceof UpstreamError) return { status: err.status, message: err.message };
  if (err instanceof LlmError) return { status: 502, message: err.message };
  if (err instanceof z.ZodError) return { status: 400, message: "Requisição inválida." };
  if (err instanceof Anthropic.AuthenticationError) {
    return { status: 503, message: "Credencial da API do Claude ausente ou inválida. Veja o README." };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { status: 429, message: "Limite de uso da API do Claude atingido. Tente de novo em instantes." };
  }
  if (err instanceof Anthropic.APIError) {
    return { status: 502, message: `API do Claude respondeu ${err.status ?? "erro"}: ${err.message}` };
  }
  const message = err instanceof Error ? err.message : String(err);
  // The SDK throws a plain error when no credential can be resolved at all.
  if (/api[_ ]?key|auth/i.test(message)) {
    return { status: 503, message: "Credencial da API do Claude não encontrada. Veja o README." };
  }
  return { status: 500, message };
}

const TurnSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1) });
const SettingsSchema = z.object({
  tone: z.enum(Object.keys(TONES) as [keyof typeof TONES, ...(keyof typeof TONES)[]]).default("friendly"),
  correctionMode: z.enum(["spoken", "screen", "off"]).default("screen"),
  level: z.enum(["auto", ...LEVELS]).default("auto"),
  language: LangSchema,
  mascotKind: z.enum(MASCOT_KINDS).default("fox"),
  // Letters, digits, spaces, apostrophes and hyphens only: the name goes into the tutor's instructions.
  mascotName: z.string().max(24).default("").transform((name) => name.replace(/[^\p{L}\p{N} '-]/gu, "").trim() || "Pip"),
});
const ChatSchema = z.object({
  mode: z.enum(["onboarding", "practice"]),
  history: z.array(TurnSchema),
  settings: SettingsSchema,
  scenario: z.string().nullable().default(null),
  targetMinutes: z.number().positive().max(240).nullable().default(null),
  elapsedMinutes: z.number().min(0).default(0),
});

const app = new Hono();

app.onError((err, c) => {
  const { status, message } = describeError(err);
  if (status >= 500) console.error(err);
  return c.json({ error: message }, status as 400);
});

app.get("/api/profile", async (c) => c.json(await loadProfile(LangSchema.parse(c.req.query("lang")))));

// The ElevenLabs voice list is optional: the local engine works without it.
async function elevenCatalog() {
  if (!process.env.ELEVENLABS_API_KEY) {
    return { voices: [], ttsModels: [], problem: "ELEVENLABS_API_KEY não está configurada no arquivo .env" };
  }
  try {
    const [voicesRes, modelsRes] = await Promise.all([
      eleven("/v2/voices?page_size=100&include_total_count=false"),
      eleven("/v1/models"),
    ]);
    const voicesBody = (await voicesRes.json()) as {
      voices: { voice_id: string; name?: string; labels?: Record<string, string>; preview_url?: string | null }[];
    };
    const modelsBody = (await modelsRes.json()) as { model_id: string; name?: string; can_do_text_to_speech?: boolean }[];
    return {
      voices: voicesBody.voices.map((v) => ({
        id: v.voice_id,
        name: v.name ?? v.voice_id,
        accent: v.labels?.accent ?? "",
        gender: v.labels?.gender ?? "",
        previewUrl: v.preview_url ?? null,
      })),
      ttsModels: modelsBody
        .filter((m) => m.can_do_text_to_speech !== false)
        .map((m) => ({ id: m.model_id, name: m.name ?? m.model_id })),
      problem: null,
    };
  } catch (err) {
    return { voices: [], ttsModels: [], problem: describeError(err).message };
  }
}

app.get("/api/config", async (c) =>
  c.json({ tones: Object.keys(TONES), chatModel: MODEL, backend: backend(), languages: LANGUAGES, localVoices: LOCAL_VOICES, ...(await elevenCatalog()) }),
);

app.post("/api/stt", async (c) => {
  const audio = await c.req.arrayBuffer();
  const lang = LangSchema.parse(c.req.query("lang"));
  if (c.req.query("engine") === "local") {
    // The browser sends mono 16 kHz samples as raw 32-bit floats.
    if (audio.byteLength < STT_SAMPLE_RATE || audio.byteLength % 4 !== 0) return c.json({ text: "" });
    return c.json({ text: await localTranscribe(new Float32Array(audio), lang) });
  }
  if (audio.byteLength < 1000) return c.json({ text: "" });
  const type = c.req.header("content-type") ?? "audio/webm";
  const form = new FormData();
  form.append("model_id", process.env.STT_MODEL ?? "scribe_v2");
  form.append("language_code", lang);
  form.append("tag_audio_events", "false");
  form.append("file", new Blob([audio], { type }), "speech.webm");
  const res = await eleven("/v1/speech-to-text", { method: "POST", body: form });
  const body = (await res.json()) as { text?: string };
  return c.json({ text: (body.text ?? "").trim() });
});

// The page calls this when the local engine is selected, so the models are loaded before the first sentence.
app.post("/api/speech/warmup", async (c) => {
  const req = z.object({ lang: LangSchema, voiceId: z.string().refine(isLocalVoice).nullable().default(null) }).parse(await c.req.json());
  warmUpLocalSpeech(req.lang, req.voiceId);
  return c.json({ ok: true });
});

const LocalTtsSchema = z.object({
  engine: z.literal("local"),
  text: z.string().min(1).max(2000),
  voiceId: z.string().refine(isLocalVoice),
  speed: z.number().min(0.7).max(1.2),
});

const TtsSchema = z.object({
  text: z.string().min(1).max(2000),
  previousText: z.string().max(2000).optional(),
  voiceId: z.string().regex(/^[A-Za-z0-9]+$/),
  modelId: z.string().regex(/^[A-Za-z0-9_.-]+$/),
  speed: z.number().min(0.7).max(1.2),
  stability: z.number().min(0).max(1),
  style: z.number().min(0).max(1),
  lang: LangSchema,
});

app.post("/api/tts", async (c) => {
  const body = (await c.req.json()) as { engine?: unknown };
  if (body.engine === "local") {
    const p = LocalTtsSchema.parse(body);
    const wav = await localSpeak(p.text, p.voiceId, p.speed);
    return new Response(wav, { headers: { "content-type": "audio/wav", "cache-control": "no-store" } });
  }
  const p = TtsSchema.parse(body);
  // Outside English the model has to be a multilingual one; the 2.5 models also take a language hint.
  const englishOnly = /^eleven_(flash_v2|turbo_v2|monolingual_v1)$/.test(p.modelId);
  const modelId = p.lang !== "en" && englishOnly ? "eleven_flash_v2_5" : p.modelId;
  const res = await eleven(`/v1/text-to-speech/${p.voiceId}/stream?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      text: p.text,
      model_id: modelId,
      language_code: /_v2_5$/.test(modelId) ? p.lang : undefined,
      previous_text: p.previousText,
      voice_settings: {
        stability: p.stability,
        similarity_boost: 0.75,
        style: p.style,
        speed: p.speed,
        use_speaker_boost: true,
      },
    }),
  });
  return new Response(res.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
});

app.post("/api/chat", async (c) => {
  const req = ChatSchema.parse(await c.req.json());
  const profile = await loadProfile(req.settings.language);
  const level = req.settings.level === "auto" ? (profile?.level ?? "B1") : req.settings.level;
  const persona = { name: req.settings.mascotName, kind: req.settings.mascotKind };
  const system =
    req.mode === "onboarding"
      ? onboardingSystem(req.settings.tone, persona, req.settings.language)
      : practiceSystem({
          tone: req.settings.tone,
          persona,
          correctionMode: req.settings.correctionMode,
          level,
          profile,
          scenario: req.scenario,
          targetMinutes: req.targetMinutes,
          elapsedMinutes: req.elapsedMinutes,
          lang: req.settings.language,
        });

  const abort = new AbortController();
  const reply = streamReply({ system, history: req.history, startMarker: START_MARKER, signal: abort.signal });

  c.header("content-type", "text/plain; charset=utf-8");
  c.header("cache-control", "no-store");
  return stream(c, async (out) => {
    out.onAbort(() => abort.abort());
    try {
      for await (const text of reply) await out.write(text);
    } catch (err) {
      if (!out.aborted) {
        console.error(err);
        await out.write(`\n[[ERROR]]${describeError(err).message}`);
      }
    }
  });
});

const CorrectionsRequest = z.object({
  utterance: z.string().min(1),
  tutorLine: z.string().default(""),
  level: z.enum(["auto", ...LEVELS]).default("auto"),
  lang: LangSchema,
});

app.post("/api/corrections", async (c) => {
  const req = CorrectionsRequest.parse(await c.req.json());
  const profile = await loadProfile(req.lang);
  const level = req.level === "auto" ? (profile?.level ?? "B1") : req.level;
  const result = await structured({
    system: correctionsSystem(level, req.lang),
    user: `<tutor_line>${req.tutorLine}</tutor_line>\n<learner_transcript>${req.utterance}</learner_transcript>`,
    schema: CorrectionsSchema,
    effort: "low",
  });
  return c.json(result ?? { corrections: [], natural_version: "" });
});

app.post("/api/assess", async (c) => {
  const { history, lang } = z.object({ history: z.array(TurnSchema).min(2), lang: LangSchema }).parse(await c.req.json());
  const transcript = history
    .map((t) => `${t.role === "user" ? "Learner" : "Tutor"}: ${t.content}`)
    .join("\n");
  const profile = await structured({
    system: assessSystem(lang),
    user: `<transcript>\n${transcript}\n</transcript>`,
    schema: ProfileSchema,
    effort: "medium",
  });
  if (!profile) throw new UpstreamError(502, "Não foi possível gerar a avaliação. Tente novamente.");
  const stored: Profile = { ...profile, done: [] };
  await saveProfile(lang, stored);
  return c.json(stored);
});

// A finished activity leaves the list and a new one, planned from recent practice, takes its place.
app.post("/api/activities/complete", async (c) => {
  const { title, lang } = z.object({ title: z.string().min(1).max(200), lang: LangSchema }).parse(await c.req.json());
  const profile = await loadProfile(lang);
  if (!profile) throw new UpstreamError(404, "Ainda não há avaliação salva.");
  const finished = profile.activities.find((activity) => activity.title === title);
  if (!finished) return c.json(profile);
  const entry = { ...finished, completedAt: Date.now() };

  const errors = new Map<string, number>();
  for (const session of (await loadSessions()).filter((session) => session.language === lang).slice(-10)) {
    for (const turn of session.turns) {
      for (const fix of turn.corrections ?? []) {
        const key = `${fix.original} -> ${fix.corrected}`;
        errors.set(key, (errors.get(key) ?? 0) + 1);
      }
    }
  }
  const frequent = [...errors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const done = [...profile.done.map((activity) => activity.title), title];
  const waiting = profile.activities.filter((activity) => activity.title !== title);
  const next = await structured({
    system: nextActivitySystem(lang),
    user: [
      `<level>${profile.level}</level>`,
      `<goal>${profile.goal}</goal>`,
      `<points_to_work_on>\n${profile.focus_points.join("\n")}\n</points_to_work_on>`,
      `<activities_done>\n${done.join("\n")}\n</activities_done>`,
      `<activities_waiting>\n${waiting.map((activity) => `${activity.title}: ${activity.description}`).join("\n")}\n</activities_waiting>`,
      `<frequent_corrections>\n${frequent.map(([fix, count]) => `${count}x ${fix}`).join("\n") || "none recorded"}\n</frequent_corrections>`,
    ].join("\n"),
    schema: ActivitySchema,
    effort: "medium",
  });
  if (!next) throw new UpstreamError(502, "Não foi possível criar a nova atividade. Tente novamente.");

  // Re-read before saving so a change made while the activity was being planned is not lost.
  const latest = (await loadProfile(lang)) ?? profile;
  const updated: Profile = {
    ...latest,
    done: latest.done.some((activity) => activity.title === title) ? latest.done : [...latest.done, entry],
    activities: [...latest.activities.filter((activity) => activity.title !== title), next],
  };
  await saveProfile(lang, updated);
  return c.json(updated);
});

app.post("/api/translate", async (c) => {
  const req = z.object({ text: z.string().min(1).max(4000), word: z.string().max(80).optional(), lang: LangSchema }).parse(await c.req.json());
  const user = req.word ? `<word>${req.word}</word>\n<text>${req.text}</text>` : `<text>${req.text}</text>`;
  const result = await structured({ system: translateSystem(req.lang), user, schema: TranslationSchema, effort: "low" });
  if (!result) throw new UpstreamError(502, "Não foi possível traduzir. Tente de novo.");
  return c.json(result);
});

// ---------- practice history (feeds the progress dashboard) ----------

const SessionSchema = z.object({
  id: z.string().regex(/^[\w-]{8,64}$/),
  startedAt: z.number(),
  lastActivityAt: z.number(),
  mode: z.enum(["onboarding", "practice"]),
  language: LangSchema,
  title: z.string().max(200),
  completed: z.boolean(),
  turns: z.array(
    z.object({
      text: z.string(),
      corrections: z.array(z.object({ original: z.string(), corrected: z.string(), explanation: z.string() })).nullable(),
    }),
  ),
});
type SessionRecord = z.infer<typeof SessionSchema>;

async function loadSessions(): Promise<SessionRecord[]> {
  try {
    return z.array(SessionSchema).parse(JSON.parse(await readFile(SESSIONS_PATH, "utf8")));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw new UpstreamError(500, "Não consegui ler data/sessions.json; o arquivo pode estar corrompido.");
  }
}

// Saves run one at a time so two quick updates cannot overwrite each other.
let sessionWrites: Promise<unknown> = Promise.resolve();

app.get("/api/sessions", async (c) => c.json(await loadSessions()));

app.put("/api/sessions/:id", async (c) => {
  const record = SessionSchema.parse({ ...((await c.req.json()) as object), id: c.req.param("id") });
  const write = sessionWrites.then(async () => {
    const sessions = await loadSessions();
    const index = sessions.findIndex((session) => session.id === record.id);
    if (index === -1) sessions.push(record);
    else sessions[index] = record;
    await mkdir(path.dirname(SESSIONS_PATH), { recursive: true });
    await writeFile(SESSIONS_PATH, JSON.stringify(sessions, null, 1));
  });
  sessionWrites = write.catch(() => {});
  await write;
  return c.json({ ok: true });
});

app.delete("/api/profile", async (c) => {
  await rm(profilePath(LangSchema.parse(c.req.query("lang"))), { force: true });
  return c.json({ ok: true });
});

// The page links its script and stylesheet with a version taken from their modification time,
// so a normal reload never runs an old cached copy against new HTML.
app.get("/", async (c) => {
  const pub = path.join(root, "public");
  let html = await readFile(path.join(pub, "index.html"), "utf8");
  for (const file of ["app.js", "style.css"]) {
    const version = Math.round((await stat(path.join(pub, file))).mtimeMs);
    html = html.replace(`"${file}"`, `"${file}?v=${version}"`);
  }
  c.header("cache-control", "no-cache");
  return c.html(html);
});

// The browser must revalidate the interface files on every load, so edits show up on a normal reload.
app.use("/*", async (c, next) => {
  await next();
  if (!c.req.path.startsWith("/api/")) c.header("cache-control", "no-cache");
});
app.use("/*", serveStatic({ root: path.relative(process.cwd(), path.join(root, "public")) || "." }));

serve({ fetch: app.fetch, port: PORT, hostname: "127.0.0.1" }, (info) => {
  console.log(`English tutor em http://localhost:${info.port}`);
  console.log(backend() === "api" ? "Claude: API (ANTHROPIC_API_KEY)" : "Claude: CLI local (assinatura do Claude Code)");
});
