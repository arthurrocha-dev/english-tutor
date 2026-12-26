import { renderDashboard } from "./dashboard.js";
import { accuracy, sessionMinutes } from "./stats.js";
import { MASCOTS, SCENES, mascotDataUrl, mascotSvg, sceneSvg } from "./mascots.js";

const $ = (id) => document.getElementById(id);
const ERROR_MARK = "\n[[ERROR]]";
const MIN_ONBOARDING_TURNS = 4;

const state = {
  config: null,
  session: null, // { mode, scenario, history: [{role, content}] }
  busy: false,
};

// ---------- settings ----------

const DEFAULTS = { language: "en", byLang: {}, engine: "local", localVoice: "", voice: "", ttsModel: "", speed: 0.95, stability: 0.45, style: 0.2, tone: "friendly", correctionMode: "screen", level: "auto", mascot: "fox", mascotName: "", scene: "room", captions: true, autoTranslate: false };
const settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem("tutor-settings") ?? "{}") };
const FIELDS = { language: "language", engine: "engine", localVoice: "local-voice", voice: "voice", ttsModel: "tts-model", speed: "speed", stability: "stability", style: "style", tone: "tone", correctionMode: "correction-mode", level: "level", mascotName: "mascot-name", scene: "scene-select" };
const NUMERIC = new Set(["speed", "stability", "style"]);

function syncSettingsUi() {
  for (const [key, id] of Object.entries(FIELDS)) {
    $(id).value = settings[key];
    if (NUMERIC.has(key)) $(`${id}-out`).textContent = Number(settings[key]).toFixed(2);
  }
  document.body.dataset.engine = settings.engine;
}

const LANGS = {
  en: { label: "Inglês", typing: "Digite em inglês…", sample: "Hi! This is how I sound. Shall we practise some English today?" },
  es: { label: "Espanhol", typing: "Digite em espanhol…", sample: "¡Hola! Así es mi voz. ¿Practicamos un poco de español hoy?" },
  fr: { label: "Francês", typing: "Digite em francês…", sample: "Bonjour ! Voici ma voix. On pratique un peu de français aujourd'hui ?" },
  it: { label: "Italiano", typing: "Digite em italiano…", sample: "Ciao! Questa è la mia voce. Facciamo un po' di pratica di italiano oggi?" },
  de: { label: "Alemão", typing: "Digite em alemão…", sample: "Hallo! So klinge ich. Wollen wir heute ein bisschen Deutsch üben?" },
  zh: { label: "Chinês", typing: "Digite em chinês…", sample: "你好！这是我的声音。我们今天练习一点中文，好吗？" },
};
if (!LANGS[settings.language]) settings.language = "en";
let activeLang = settings.language;
const lang = () => settings.language;

/** Level and local voice are kept per study language; this swaps them when the language changes. */
function swapLanguageSettings() {
  settings.byLang[activeLang] = { level: settings.level, localVoice: settings.localVoice };
  const saved = settings.byLang[settings.language] ?? {};
  settings.level = saved.level ?? "auto";
  settings.localVoice = saved.localVoice ?? "";
  activeLang = settings.language;
}

/** Fills everything that depends on the study language: voices, saved assessment, labels. */
async function applyLanguage() {
  const voices = (state.config.localVoices ?? []).filter((v) => v.lang === lang());
  fillSelect($("local-voice"), voices, (v) => [v.name, v.accent, v.gender].filter(Boolean).join(" · "));
  if (!voices.some((v) => v.id === settings.localVoice)) settings.localVoice = voices[0]?.id ?? "";
  $("lang-name").textContent = LANGS[lang()].label;
  $("text-input").placeholder = LANGS[lang()].typing;
  saveSettings();
  syncSettingsUi();
  applyEngine();
  try {
    state.config.profile = await (await api(`/api/profile?lang=${lang()}`)).json();
  } catch (err) {
    showError(err.message);
  }
  renderProfile();
  if (!state.session) renderEmpty("");
}

const isLocal = () => settings.engine !== "elevenlabs";
const activeVoice = () => (isLocal() ? settings.localVoice : settings.voice);

/** Shows what the chosen speech engine needs, and gets the local models loading ahead of the first sentence. */
function applyEngine() {
  const problem = state.config?.problem;
  $("banner").hidden = isLocal() || !problem;
  if (problem) $("banner").textContent = `ElevenLabs: ${problem}. A conversa funciona por texto, ou troque o motor de voz para Local nas configurações.`;
  $("engine-note").textContent = isLocal()
    ? "Na primeira vez em cada idioma baixa a voz (cerca de 65 MB) e, uma única vez, o modelo de escuta (200 MB); depois funciona sem internet."
    : "Cada fala do tutor e cada gravação sua consomem créditos do ElevenLabs.";
  if (isLocal() && state.config?.localVoices) postJson("/api/speech/warmup", { lang: lang(), voiceId: settings.localVoice || null }).catch(() => {});
}

for (const [key, id] of Object.entries(FIELDS)) {
  $(id).addEventListener("input", () => {
    settings[key] = NUMERIC.has(key) ? Number($(id).value) : $(id).value;
    saveSettings();
    syncSettingsUi();
    if (key === "mascotName" || key === "scene") renderTutor();
    if (key === "engine" || key === "localVoice") { stopSpeaking(); applyEngine(); }
    if (key === "language") { stopSpeaking(); swapLanguageSettings(); applyLanguage(); }
  });
}

function saveSettings() {
  localStorage.setItem("tutor-settings", JSON.stringify(settings));
}

// ---------- tutor mascot ----------

/** The chosen mascot and the name the learner gave it (or its default name). */
function tutor() {
  const mascot = MASCOTS.find((m) => m.id === settings.mascot) ?? MASCOTS[0];
  return { ...mascot, name: settings.mascotName.trim() || mascot.defaultName };
}

function mascotElement(id) {
  const el = Object.assign(document.createElement("span"), { className: "mascot" });
  el.innerHTML = mascotSvg(id); // static drawing from mascots.js, no user input
  return el;
}

function renderTutor() {
  const current = tutor();
  document.documentElement.style.setProperty("--mascot", mascotDataUrl(current.id));
  $("stage-mascot").innerHTML = mascotSvg(current.id, { bust: true }); // static drawings from mascots.js
  $("scene").innerHTML = sceneSvg(settings.scene);
  $("mascot-name").placeholder = current.defaultName;
  if (!$("scene-select").options.length) fillSelect($("scene-select"), SCENES, (scene) => scene.label);
  $("scene-select").value = settings.scene;
  $("session-title").textContent = state.session ? `${current.name} · ${state.session.title}` : "";
  $("mascot-list").replaceChildren(
    ...MASCOTS.map((mascot) => {
      const button = Object.assign(document.createElement("button"), { type: "button", className: "mascot-option" });
      button.classList.toggle("selected", mascot.id === current.id);
      button.append(mascotElement(mascot.id), mascot.label);
      button.onclick = () => {
        settings.mascot = mascot.id;
        saveSettings();
        renderTutor();
      };
      return button;
    }),
  );
  if (!state.session) renderEmpty();
}

let emptyText = "";

/** The idle screen: the tutor mascot with a short invitation. */
function renderEmpty(text) {
  if (text !== undefined) emptyText = text;
  const current = tutor();
  const fallback = state.config?.profile
    ? `Oi! Eu sou ${current.name}. Escolha uma atividade ao lado para praticar.`
    : `Oi! Eu sou ${current.name}. Vamos começar por uma conversa rápida de avaliação?`;
  clearStage();
  $("caption").textContent = emptyText || fallback;
  delete $("caption").setTranslation;
}

function fillSelect(select, items, label) {
  select.replaceChildren(...items.map((item) => new Option(label(item), item.id)));
}

// ---------- api ----------

async function api(path, options = {}) {
  const res = await fetch(path, options);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Erro ${res.status}`);
  }
  return res;
}

const postJson = (path, body, signal) =>
  api(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });

/** Decodes a recording into the mono 16 kHz samples the local speech recogniser expects. */
async function toSamples(blob) {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16_000), 16_000);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    return (await offline.startRendering()).getChannelData(0);
  } finally {
    context.close();
  }
}

// ---------- speech output ----------

const player = new Audio();
player.addEventListener("playing", () => document.body.classList.add("speaking"));
for (const type of ["pause", "ended", "error"]) player.addEventListener(type, () => document.body.classList.remove("speaking"));
let speechRun = 0; // bumping this cancels any speech in flight

function stopSpeaking() {
  speechRun++;
  player.pause();
}

function fetchSpeech(text, previousText) {
  if (isLocal()) {
    return postJson("/api/tts", { engine: "local", text, voiceId: settings.localVoice, speed: settings.speed }).then((res) => res.blob());
  }
  return postJson("/api/tts", {
    text,
    previousText: previousText || undefined,
    voiceId: settings.voice,
    modelId: settings.ttsModel,
    speed: settings.speed,
    stability: settings.stability,
    style: settings.style,
    lang: lang(),
  }).then((res) => res.blob());
}

function playBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const done = () => { URL.revokeObjectURL(url); resolve(); };
    player.onended = done;
    player.onpause = done;
    player.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Falha ao tocar o áudio.")); };
    player.src = url;
    player.play().catch(reject);
  });
}

// Speaks sentences in order as they are pushed; audio for later sentences is fetched while earlier ones play.
function createSpeaker() {
  const run = ++speechRun;
  const queue = [];
  let spoken = "";
  let playing = false;
  let failed = false;

  async function drain() {
    if (playing) return;
    playing = true;
    while (queue.length && run === speechRun) {
      try {
        const blob = await queue.shift();
        if (run !== speechRun) break;
        await playBlob(blob);
      } catch (err) {
        if (!failed && run === speechRun) showError(err.message);
        failed = true;
      }
    }
    playing = false;
  }

  return {
    say(text) {
      if (run !== speechRun || !activeVoice()) return;
      queue.push(fetchSpeech(text, spoken));
      spoken += ` ${text}`;
      drain();
    },
    /** Resolves once everything queued has been spoken; false if the speech was cut off. */
    async finished() {
      while ((queue.length || playing) && run === speechRun) await new Promise((resolve) => setTimeout(resolve, 200));
      return run === speechRun;
    },
  };
}

function speakWhole(text) {
  stopSpeaking();
  createSpeaker().say(text);
}

// Pulls complete sentences out of a growing buffer; very short ones are held back to avoid choppy audio.
function takeSentences(buffer, flush = false) {
  const out = [];
  let rest = buffer;
  let held = "";
  for (;;) {
    // Chinese sentence marks are not followed by a space.
    const match = rest.match(/^[\s\S]*?(?:[.!?…]+["')\]]*\s+|[。！？]+[”」]*\s*)/);
    if (!match) break;
    held += match[0];
    rest = rest.slice(match[0].length);
    if (held.trim().length >= (/[。！？]/.test(held) ? 6 : 24)) { out.push(held.trim()); held = ""; }
  }
  rest = held + rest;
  if (flush && rest.trim()) { out.push(rest.trim()); rest = ""; }
  return [out, rest];
}

// ---------- chat rendering ----------

const chat = $("chat");

function addMessage(role, text = "") {
  const el = document.createElement("div");
  el.className = `msg ${role}`;
  el.textContent = text;
  chat.append(el);
  chat.scrollTop = chat.scrollHeight;
  return el;
}

function showError(message) {
  addMessage("error", message);
  $("stage-error").textContent = message;
}

/** Empties the call screen: captions, the learner's last line, corrections and errors. */
function clearStage() {
  $("caption").replaceChildren();
  $("you-said").hidden = true;
  $("stage-fixes").replaceChildren();
  $("stage-error").textContent = "";
}

function addReplay(el, text) {
  const button = document.createElement("button");
  button.className = "replay";
  button.title = "Ouvir de novo";
  button.textContent = "🔊";
  button.onclick = () => speakWhole(text);
  el.append(button);
}

// ---------- translation ----------

const translations = new Map();

function translate(text, word) {
  const key = `${lang()}|${word ?? ""}|${text}`;
  if (!translations.has(key)) {
    const request = postJson("/api/translate", { text, word, lang: lang() })
      .then((res) => res.json())
      .then((body) => body.translation);
    request.catch(() => translations.delete(key));
    translations.set(key, request);
  }
  return translations.get(key);
}

const tip = Object.assign(document.createElement("div"), { id: "tip", hidden: true });
document.body.append(tip);
let tipWord = null;

function hideTip() {
  tip.hidden = true;
  tipWord?.classList.remove("active");
  tipWord = null;
}

/** The sentence of `text` that contains the character at `index`. */
function sentenceAt(text, index) {
  let start = 0;
  for (const sentence of text.match(/[^.!?…。！？]+[.!?…。！？]*["')\]”」]*\s*/g) ?? [text]) {
    if (index < start + sentence.length) return sentence.trim();
    start += sentence.length;
  }
  return text;
}

function tipButton(label, onclick) {
  const button = Object.assign(document.createElement("button"), { type: "button", textContent: label });
  button.onclick = onclick;
  return button;
}

async function showWordTip(span, text) {
  if (tipWord === span) return hideTip();
  hideTip();
  tipWord = span;
  span.classList.add("active");
  const meaningBox = Object.assign(document.createElement("div"), { textContent: "…" });
  const actions = Object.assign(document.createElement("div"), { className: "tip-actions" });
  actions.append(
    tipButton("🔊 Palavra", () => speakWhole(span.textContent)),
    tipButton("🔊 Frase", () => speakWhole(sentenceAt(text, Number(span.dataset.at)))),
  );
  tip.replaceChildren(meaningBox, actions);
  tip.hidden = false;
  const place = () => {
    const box = span.getBoundingClientRect();
    const left = Math.min(Math.max(8, box.left + box.width / 2 - tip.offsetWidth / 2), innerWidth - tip.offsetWidth - 8);
    const above = box.top - tip.offsetHeight - 6;
    tip.style.left = `${left}px`;
    tip.style.top = `${above < 8 ? box.bottom + 6 : above}px`;
  };
  place();
  try {
    const meaning = await translate(text, span.textContent);
    if (tipWord !== span) return;
    meaningBox.textContent = meaning;
  } catch (err) {
    if (tipWord !== span) return;
    meaningBox.textContent = err.message;
  }
  place();
}

document.addEventListener("click", (e) => { if (!e.target.closest(".w, #tip")) hideTip(); });
chat.addEventListener("scroll", hideTip);

// Fills an element with a finished tutor line: clickable words, a replay button and a translate button.
function fillTutorLine(bubble, text) {
  const line = document.createElement("span");
  let at = 0;
  // The segmenter finds words in any language, including Chinese, which has no spaces.
  for (const { segment: part, isWordLike } of new Intl.Segmenter(lang(), { granularity: "word" }).segment(text)) {
    const offset = at;
    at += part.length;
    if (isWordLike && /\p{L}/u.test(part)) {
      const word = Object.assign(document.createElement("span"), { className: "w", textContent: part });
      word.dataset.at = offset;
      word.onclick = () => showWordTip(word, text);
      line.append(word);
    } else if (part) {
      line.append(part);
    }
  }
  bubble.replaceChildren(line);
  addReplay(bubble, text);

  const button = Object.assign(document.createElement("button"), { className: "replay", title: "Traduzir a mensagem", textContent: "Traduzir" });
  let box = null;
  // Shows or hides the Portuguese translation under the line, fetching it the first time.
  bubble.setTranslation = async (visible) => {
    if (box) { box.hidden = !visible; return; }
    if (!visible) return;
    box = Object.assign(document.createElement("div"), { className: "translation", textContent: "Traduzindo…" });
    bubble.append(box);
    chat.scrollTop = chat.scrollHeight;
    try {
      box.textContent = await translate(text);
    } catch (err) {
      box.remove();
      box = null;
      showError(`Tradução: ${err.message}`);
    }
  };
  button.onclick = () => bubble.setTranslation(!box || box.hidden);
  bubble.append(button);
}

// ---------- captions and live translation ----------

/** Applies the two call toggles: captions on screen, and automatic translation of each tutor line. */
function applyCallOptions() {
  document.body.classList.toggle("no-captions", !settings.captions);
  $("toggle-captions").setAttribute("aria-pressed", settings.captions);
  $("toggle-translation").setAttribute("aria-pressed", settings.autoTranslate);
  $("caption").setTranslation?.(settings.autoTranslate);
}

function toggleCaptions() {
  settings.captions = !settings.captions;
  saveSettings();
  applyCallOptions();
}

function toggleTranslation() {
  settings.autoTranslate = !settings.autoTranslate;
  // The translation lives inside the captions, so turning it on brings them back.
  if (settings.autoTranslate) settings.captions = true;
  saveSettings();
  applyCallOptions();
}

function buildFixes(result) {
  const box = document.createElement("div");
  if (!result.corrections.length && !result.natural_version) {
    box.className = "fixes ok";
    box.textContent = "✓ sem correções";
  } else {
    box.className = "fixes";
    for (const fix of result.corrections) {
      const row = document.createElement("div");
      row.className = "fix";
      const del = document.createElement("del");
      del.textContent = fix.original;
      const ins = document.createElement("ins");
      ins.textContent = fix.corrected;
      const why = document.createElement("em");
      why.textContent = fix.explanation;
      row.append(del, " → ", ins, why);
      box.append(row);
    }
    if (result.natural_version) {
      const natural = document.createElement("div");
      natural.className = "natural";
      natural.textContent = `Mais natural: ${result.natural_version}`;
      addReplay(natural, result.natural_version);
      box.append(natural);
    }
  }
  return box;
}

function renderFixes(anchor, result) {
  anchor.after(buildFixes(result));
  $("stage-fixes").replaceChildren(buildFixes(result));
  chat.scrollTop = chat.scrollHeight;
}

// ---------- conversation ----------

function setStatus(text) {
  $("status").textContent = text || "";
}

function userTurns() {
  return state.session.history.filter((t) => t.role === "user").length;
}

function updateHeader() {
  const s = state.session;
  $("call-tag").hidden = !s;
  document.body.classList.toggle("in-call", !!s);
  $("composer").hidden = !s;
  if (!s) { chat.hidden = true; return; }
  $("finish-onboarding").hidden = s.mode !== "onboarding";
  $("finish-onboarding").disabled = state.busy || userTurns() < MIN_ONBOARDING_TURNS;
}

async function tutorTurn() {
  const s = state.session;
  state.busy = true;
  updateHeader();
  setStatus("Tutor pensando…");
  const bubble = addMessage("assistant pending", "…");
  const caption = $("caption");
  caption.textContent = "…";
  $("stage-error").textContent = "";
  const speaker = createSpeaker();
  let text = "";
  let unsent = "";
  let ended = false;
  try {
    const res = await postJson("/api/chat", {
      mode: s.mode,
      history: s.history,
      scenario: s.scenario,
      targetMinutes: s.minutes,
      elapsedMinutes: (Date.now() - s.startedAt) / 60_000,
      settings: { tone: settings.tone, correctionMode: settings.correctionMode, level: settings.level, language: lang(), mascotName: tutor().name, mascotKind: tutor().id },
    });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let raw = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      raw += value;
      const cut = raw.indexOf(ERROR_MARK);
      const visible = cut === -1 ? raw : raw.slice(0, cut);
      // Hold back a tail that could be the start of the error marker.
      const safe = cut === -1 ? visible.slice(0, Math.max(text.length, visible.length - ERROR_MARK.length)) : visible;
      if (safe.length > text.length) {
        unsent += safe.slice(text.length);
        text = safe;
        bubble.className = "msg assistant";
        bubble.textContent = text;
        caption.textContent = text;
        chat.scrollTop = chat.scrollHeight;
        const [sentences, rest] = takeSentences(unsent);
        unsent = rest;
        sentences.forEach((sentence) => speaker.say(sentence));
        setStatus("");
      }
    }
    const cut = raw.indexOf(ERROR_MARK);
    let finalText = (cut === -1 ? raw : raw.slice(0, cut)).trim();
    // The tutor closes the activity by ending its last line with this marker.
    if (/\[END\]$/.test(finalText)) {
      ended = true;
      finalText = finalText.replace(/\s*\[END\]$/, "");
    }
    if (finalText.length > text.length) unsent += finalText.slice(text.length);
    text = finalText;
    const [sentences] = takeSentences(unsent, true);
    sentences.forEach((sentence) => speaker.say(sentence));
    if (text && state.session === s) {
      bubble.className = "msg assistant";
      fillTutorLine(bubble, text);
      fillTutorLine(caption, text);
      if (settings.autoTranslate) caption.setTranslation(true);
      s.history.push({ role: "assistant", content: text });
    } else {
      bubble.remove();
      if (state.session === s) caption.replaceChildren();
    }
    if (cut !== -1) showError(raw.slice(cut + ERROR_MARK.length));
  } catch (err) {
    bubble.remove();
    caption.replaceChildren();
    showError(err.message);
  } finally {
    state.busy = false;
    setStatus("");
    updateHeader();
  }
  if (state.session === s) {
    saveSession(s);
    if (ended) wrapUp(s, speaker);
  }
}

/** Stores the session's progress on the server; the dashboard is built from these records. */
function saveSession(s) {
  if (!s.turns.length) return;
  s.lastActivityAt = Date.now();
  const record = { id: s.id, language: s.language, startedAt: s.startedAt, lastActivityAt: s.lastActivityAt, mode: s.mode, title: s.title, completed: s.completed, turns: s.turns };
  api(`/api/sessions/${s.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(record) }).catch((err) =>
    console.error("Falha ao salvar a sessão", err),
  );
}

function sessionSummary(s, lead) {
  if (!s.turns.length) return undefined;
  const result = accuracy([s]);
  const parts = [`${sessionMinutes(s)} min`, `${s.turns.length} ${s.turns.length === 1 ? "fala" : "falas"}`];
  if (result) parts.push(`${result.pct}% sem correção`);
  return `${lead} ${parts.join(" · ")}. Veja a evolução em "Meu progresso".`;
}

/** The tutor said goodbye: let the closing line play, then hang up on its own. */
async function wrapUp(s, speaker) {
  s.completed = true;
  saveSession(s);
  state.busy = true;
  updateHeader();
  setStatus("Atividade concluída");
  await speaker.finished();
  await new Promise((resolve) => setTimeout(resolve, 2500));
  state.busy = false;
  setStatus("");
  if (state.session === s) endSession(sessionSummary(s, "Atividade concluída!"));
}

async function userSaid(text) {
  const s = state.session;
  if (!s || state.busy || !text) return;
  const lastTutor = [...s.history].reverse().find((t) => t.role === "assistant")?.content ?? "";
  const bubble = addMessage("user", text);
  $("you-said").textContent = text;
  $("you-said").hidden = false;
  $("stage-fixes").replaceChildren();
  s.history.push({ role: "user", content: text });
  const turn = { text, corrections: null };
  s.turns.push(turn);
  saveSession(s);
  if (s.mode === "practice" && settings.correctionMode !== "off") {
    postJson("/api/corrections", { utterance: text, tutorLine: lastTutor, level: settings.level, lang: lang() })
      .then((res) => res.json())
      .then((result) => {
        turn.corrections = result.corrections;
        saveSession(s);
        renderFixes(bubble, result);
      })
      .catch((err) => showError(`Correções: ${err.message}`));
  }
  await tutorTurn();
}

function startSession(mode, title, scenario = null, minutes = null) {
  stopSpeaking();
  state.session = { id: crypto.randomUUID(), language: lang(), startedAt: Date.now(), lastActivityAt: Date.now(), mode, scenario, title, minutes, completed: false, history: [], turns: [] };
  chat.replaceChildren();
  clearStage();
  emptyText = "";
  $("session-title").textContent = `${tutor().name} · ${title}`;
  updateHeader();
  tutorTurn();
}

/** An activity counts as done when the tutor closed it, or when the learner hung up past half its planned time. */
function activityFinished(s) {
  if (!s.scenario || !s.turns.length) return false;
  return s.completed || (s.minutes && Date.now() - s.startedAt >= s.minutes * 30_000);
}

/** Retires a finished activity; the server plans a new one to take its place. */
async function completeActivity(title) {
  state.planning = title;
  renderProfile();
  try {
    state.config.profile = await (await postJson("/api/activities/complete", { title, lang: lang() })).json();
  } catch (err) {
    showError(`Nova atividade: ${err.message}`);
  }
  state.planning = null;
  renderProfile();
}

function endSession(message) {
  const s = state.session;
  stopSpeaking();
  if (s) saveSession(s);
  if (s && activityFinished(s)) completeActivity(s.title);
  state.session = null;
  renderEmpty(message ?? (s && sessionSummary(s, "Conversa encerrada.")) ?? "");
  updateHeader();
}

// ---------- recording (push to talk) ----------

let recorder = null;
let recordStart = 0;

async function startRecording() {
  if (recorder || state.busy || !state.session) return;
  stopSpeaking();
  let media;
  try {
    media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    showError("Não consegui acessar o microfone. Libere a permissão no navegador.");
    return;
  }
  const chunks = [];
  const rec = new MediaRecorder(media);
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.onstop = async () => {
    media.getTracks().forEach((t) => t.stop());
    $("talk").classList.remove("recording");
    setStatus("");
    if (performance.now() - recordStart < 400) { setStatus("Muito curto, segure enquanto fala."); return; }
    const blob = new Blob(chunks, { type: rec.mimeType });
    setStatus("Transcrevendo…");
    try {
      const res = isLocal()
        ? await api(`/api/stt?engine=local&lang=${lang()}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: await toSamples(blob) })
        : await api(`/api/stt?lang=${lang()}`, { method: "POST", headers: { "content-type": rec.mimeType }, body: blob });
      const { text } = await res.json();
      setStatus("");
      if (text) await userSaid(text);
      else setStatus("Não entendi, tente de novo.");
    } catch (err) {
      setStatus("");
      showError(err.message);
    }
  };
  recorder = rec;
  recordStart = performance.now();
  rec.start();
  $("talk").classList.add("recording");
  setStatus("Gravando… solte para enviar");
  if (stopRequested) stopRecording();
}

let stopRequested = false;

function stopRecording() {
  if (!recorder) { stopRequested = true; return; }
  stopRequested = false;
  if (recorder.state !== "inactive") recorder.stop();
  recorder = null;
}

function pressTalk() { stopRequested = false; startRecording(); }

$("talk").addEventListener("pointerdown", (e) => { e.preventDefault(); pressTalk(); });
for (const type of ["pointerup", "pointerleave", "pointercancel"]) $("talk").addEventListener(type, stopRecording);

const typing = (e) => ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName) || !!document.querySelector("dialog[open]");
document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.repeat || typing(e)) return;
  e.preventDefault();
  pressTalk();
});
document.addEventListener("keyup", (e) => {
  if (e.code !== "Space" || typing(e)) return;
  e.preventDefault();
  stopRecording();
});

// During a conversation: R repeats the tutor's last line, T toggles live translation, L toggles captions.
document.addEventListener("keydown", (e) => {
  if (!state.session || e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
  if (e.code === "KeyR") {
    const last = state.session.history.findLast((turn) => turn.role === "assistant");
    if (last) speakWhole(last.content);
  } else if (e.code === "KeyT") toggleTranslation();
  else if (e.code === "KeyL") toggleCaptions();
});

$("toggle-captions").onclick = toggleCaptions;
$("toggle-translation").onclick = toggleTranslation;

$("text-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = $("text-input").value.trim();
  if (!text || state.busy) return;
  $("text-input").value = "";
  stopSpeaking();
  userSaid(text);
});

// ---------- profile ----------

function renderProfile() {
  const profile = state.config.profile;
  $("profile-box").hidden = !profile;
  $("no-profile-box").hidden = !!profile;
  $("level-chip").hidden = !profile;
  if (!profile) return;
  $("level-badge").textContent = profile.level;
  $("profile-level").textContent = profile.level;
  $("goal").textContent = profile.goal;
  $("level-summary").textContent = profile.level_summary;
  const items = (list) => list.map((text) => Object.assign(document.createElement("li"), { textContent: text }));
  $("strengths").replaceChildren(...items(profile.strengths));
  $("focus-points").replaceChildren(...items(profile.focus_points));
  const done = profile.done?.length ?? 0;
  $("done-count").textContent = `${done} ${done === 1 ? "concluída" : "concluídas"}`;
  $("done-count").hidden = !done;
  const planning = Object.assign(document.createElement("div"), { className: "activity planning", textContent: "Preparando uma nova atividade…" });
  $("activities").replaceChildren(
    ...profile.activities.filter((activity) => activity.title !== state.planning).map((activity) => {
      const button = document.createElement("button");
      button.className = "activity";
      const title = document.createElement("b");
      title.textContent = `${activity.title} · ${activity.minutes} min`;
      const desc = document.createElement("span");
      desc.textContent = activity.description;
      button.append(title, desc);
      button.onclick = () => startSession("practice", activity.title, activity.scenario, activity.minutes);
      return button;
    }),
    ...(state.planning ? [planning] : []),
  );
}

$("start-onboarding").onclick = () => startSession("onboarding", "Avaliação inicial");
$("free-talk").onclick = () => startSession("practice", "Conversa livre");
$("end-session").onclick = () => endSession();
/** History of finished activities, newest first, each with the numbers of the session that closed it. */
$("done-count").onclick = async () => {
  const done = [...(state.config.profile?.done ?? [])].reverse();
  let sessions = [];
  try {
    sessions = (await (await api("/api/sessions")).json()).filter((s) => s.language === lang());
  } catch {
    // The list is still useful without the session numbers.
  }
  const make = (tag, props, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  $("done-body").replaceChildren(
    ...done.map((activity) => {
      const session = sessions
        .filter((s) => s.title === activity.title && s.turns.length && (!activity.completedAt || s.startedAt <= activity.completedAt))
        .sort((a, b) => b.startedAt - a.startedAt)[0];
      const when = activity.completedAt ?? session?.lastActivityAt;
      const item = make(
        "article",
        { className: "done-item" },
        make(
          "header",
          {},
          make("b", { textContent: activity.title }),
          make("time", { textContent: when ? new Date(when).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" }) : "" }),
        ),
      );
      if (activity.description) item.append(make("p", { textContent: activity.description }));
      if (session) {
        const result = accuracy([session]);
        const parts = [`${sessionMinutes(session)} min`, `${session.turns.length} ${session.turns.length === 1 ? "fala" : "falas"}`];
        if (result) parts.push(`${result.pct}% sem correção`);
        item.append(make("span", { className: "meta", textContent: parts.join(" · ") }));
      }
      if (activity.scenario) {
        const again = make("button", { className: "ghost small", textContent: "Praticar de novo" });
        again.onclick = () => {
          $("done").close();
          startSession("practice", activity.title, activity.scenario, activity.minutes);
        };
        item.append(again);
      }
      return item;
    }),
  );
  $("done").showModal();
};
$("open-dashboard").onclick = async () => {
  $("dashboard").showModal();
  try {
    const sessions = await (await api("/api/sessions")).json();
    renderDashboard($("dashboard-body"), sessions.filter((s) => s.language === lang()));
  } catch (err) {
    $("dashboard-body").textContent = err.message;
  }
};
$("toggle-transcript").onclick = () => {
  chat.hidden = !chat.hidden;
  chat.scrollTop = chat.scrollHeight;
};

$("finish-onboarding").onclick = async () => {
  const s = state.session;
  stopSpeaking();
  state.busy = true;
  updateHeader();
  const note = addMessage("assistant pending", "Analisando a conversa e montando seu plano…");
  try {
    const res = await postJson("/api/assess", { history: s.history, lang: lang() });
    state.config.profile = await res.json();
    renderProfile();
    state.busy = false;
    endSession();
    renderEmpty(`Seu nível é ${state.config.profile.level}. Escolha uma atividade ao lado para praticar.`);
  } catch (err) {
    note.remove();
    showError(err.message);
    state.busy = false;
    updateHeader();
  }
};

$("redo").onclick = async () => {
  if (!confirm("Apagar a avaliação atual e refazer a conversa inicial?")) return;
  await api(`/api/profile?lang=${lang()}`, { method: "DELETE" });
  $("profile").close();
  state.config.profile = null;
  renderProfile();
  startSession("onboarding", "Avaliação inicial");
};

const settingsDialog = $("settings");
$("open-settings").onclick = () => settingsDialog.showModal();
$("level-chip").onclick = () => $("profile").showModal();
for (const dialog of document.querySelectorAll("dialog")) {
  // A click on the backdrop lands on the dialog element itself.
  dialog.addEventListener("click", (e) => { if (e.target === dialog || e.target.closest("[data-close]")) dialog.close(); });
}

$("preview").onclick = (e) => {
  e.preventDefault();
  if (isLocal()) {
    speakWhole(LANGS[lang()].sample);
    return;
  }
  const voice = state.config.voices.find((v) => v.id === settings.voice);
  if (!voice?.previewUrl) return;
  stopSpeaking();
  player.src = voice.previewUrl;
  player.play();
};

// ---------- boot ----------

if (location.hash === "#settings") settingsDialog.showModal();
if (location.hash === "#profile") $("profile").showModal();

// The saved assessment comes first so the page is usable before the voice list arrives.
state.config = { profile: null, voices: [], ttsModels: [] };
syncSettingsUi();
applyCallOptions();
renderTutor();
try {
  state.config.profile = await (await api(`/api/profile?lang=${lang()}`)).json();
} catch (err) {
  showError(err.message);
}
renderProfile();
renderTutor();

try {
  Object.assign(state.config, await (await api("/api/config")).json());
  const { voices, ttsModels } = state.config;
  fillSelect($("voice"), voices, (v) => [v.name, v.accent, v.gender].filter(Boolean).join(" · "));
  fillSelect($("tts-model"), ttsModels, (m) => m.name);
  if (!voices.some((v) => v.id === settings.voice)) settings.voice = voices[0]?.id ?? "";
  if (!ttsModels.some((m) => m.id === settings.ttsModel)) {
    settings.ttsModel = (ttsModels.find((m) => m.id.includes("flash")) ?? ttsModels[0])?.id ?? "";
  }
  await applyLanguage();
} catch (err) {
  $("banner").hidden = false;
  $("banner").textContent = err.message;
}
