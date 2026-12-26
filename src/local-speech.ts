// The local speech engine: one library (sherpa-onnx) does both the tutor's voice (Piper voices) and
// listening (Whisper), for every study language, on this machine and free of charge.
// Models are downloaded on first use into models/ (about 65 MB per voice, 200 MB for listening).

import { spawn } from "node:child_process";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import type { Lang } from "./prompts.ts";

const MODELS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "models");
const RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download";
const WHISPER = process.env.LOCAL_STT_MODEL === "small" ? "small" : "base";
const THREADS = 4;

type Audio = { samples: Float32Array; sampleRate: number };
type Tts = { generate(request: { text: string; sid: number; speed: number }): Audio };
type Recognizer = {
  createStream(): { acceptWaveform(audio: Audio): void };
  decode(stream: unknown): void;
  getResult(stream: unknown): { text: string };
};
type Sherpa = { OfflineTts: new (config: unknown) => Tts; OfflineRecognizer: new (config: unknown) => Recognizer };

let library: Sherpa | undefined;
const sherpa = (): Sherpa => (library ??= createRequire(import.meta.url)("sherpa-onnx-node") as Sherpa);

/** Voices by language. To add a language or a voice, add a line: the id is the Piper voice name. */
export const LOCAL_VOICES: { id: string; lang: Lang; name: string; accent: string; gender: string }[] = [
  { id: "en_US-lessac-medium", lang: "en", name: "Lessac", accent: "americana", gender: "feminina" },
  { id: "en_US-amy-medium", lang: "en", name: "Amy", accent: "americana", gender: "feminina" },
  { id: "en_US-hfc_female-medium", lang: "en", name: "HFC", accent: "americana", gender: "feminina" },
  { id: "en_US-ryan-medium", lang: "en", name: "Ryan", accent: "americana", gender: "masculina" },
  { id: "en_US-joe-medium", lang: "en", name: "Joe", accent: "americana", gender: "masculina" },
  { id: "en_GB-alba-medium", lang: "en", name: "Alba", accent: "britânica", gender: "feminina" },
  { id: "en_GB-cori-medium", lang: "en", name: "Cori", accent: "britânica", gender: "feminina" },
  { id: "en_GB-northern_english_male-medium", lang: "en", name: "Northern", accent: "britânica", gender: "masculina" },
  { id: "es_ES-davefx-medium", lang: "es", name: "Dave", accent: "Espanha", gender: "masculina" },
  { id: "es_ES-sharvard-medium", lang: "es", name: "Sharvard", accent: "Espanha", gender: "" },
  { id: "es_MX-claude-high", lang: "es", name: "Claude", accent: "México", gender: "" },
  { id: "es_MX-ald-medium", lang: "es", name: "Ald", accent: "México", gender: "masculina" },
  { id: "fr_FR-siwis-medium", lang: "fr", name: "Siwis", accent: "França", gender: "feminina" },
  { id: "fr_FR-tom-medium", lang: "fr", name: "Tom", accent: "França", gender: "masculina" },
  { id: "fr_FR-upmc-medium", lang: "fr", name: "UPMC", accent: "França", gender: "" },
  { id: "it_IT-paola-medium", lang: "it", name: "Paola", accent: "Itália", gender: "feminina" },
  { id: "it_IT-riccardo-x_low", lang: "it", name: "Riccardo", accent: "Itália", gender: "masculina" },
  { id: "de_DE-thorsten-medium", lang: "de", name: "Thorsten", accent: "Alemanha", gender: "masculina" },
  { id: "de_DE-kerstin-low", lang: "de", name: "Kerstin", accent: "Alemanha", gender: "feminina" },
  { id: "de_DE-eva_k-x_low", lang: "de", name: "Eva", accent: "Alemanha", gender: "feminina" },
  { id: "zh_CN-huayan-medium", lang: "zh", name: "Huayan", accent: "China", gender: "feminina" },
];

export const isLocalVoice = (id: string): boolean => LOCAL_VOICES.some((voice) => voice.id === id);

// ---------- model files ----------

const downloads = new Map<string, Promise<string>>();

/** Makes sure a model folder exists under models/, downloading and unpacking it the first time. */
function modelDir(name: string, url: string): Promise<string> {
  let ready = downloads.get(name);
  if (!ready) {
    ready = fetchModel(name, url).catch((err) => {
      downloads.delete(name); // let the next request try again
      throw err;
    });
    downloads.set(name, ready);
  }
  return ready;
}

async function fetchModel(name: string, url: string): Promise<string> {
  const dir = path.join(MODELS_DIR, name);
  if (await stat(dir).then(() => true, () => false)) return dir;
  console.log(`Baixando o modelo de voz ${name}…`);
  await mkdir(MODELS_DIR, { recursive: true });
  const archive = path.join(MODELS_DIR, `${name}.tar.bz2.part`);
  const unpacked = path.join(MODELS_DIR, `${name}.part`);
  try {
    const res = await fetch(url);
    if (!res.ok || !res.body) throw new Error(`o download de ${name} respondeu ${res.status}`);
    await pipeline(Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(archive));
    await rm(unpacked, { recursive: true, force: true });
    await mkdir(unpacked);
    await new Promise<void>((resolve, reject) => {
      const tar = spawn("tar", ["xjf", archive, "-C", unpacked, "--strip-components=1"], { stdio: "ignore" });
      tar.on("error", reject);
      tar.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`tar terminou com código ${code}`))));
    });
    await rename(unpacked, dir); // only a complete model ever gets the final name
    console.log(`Modelo ${name} pronto.`);
    return dir;
  } catch (err) {
    await rm(unpacked, { recursive: true, force: true });
    throw new Error(`Não consegui baixar o modelo ${name}: ${err instanceof Error ? err.message : err}`);
  } finally {
    await rm(archive, { force: true });
  }
}

// ---------- voice ----------

const voices = new Map<string, Promise<Tts>>();

function loadVoice(id: string): Promise<Tts> {
  let voice = voices.get(id);
  if (!voice) {
    voice = modelDir(`vits-piper-${id}`, `${RELEASES}/tts-models/vits-piper-${id}.tar.bz2`).then(
      (dir) =>
        new (sherpa().OfflineTts)({
          model: {
            vits: { model: path.join(dir, `${id}.onnx`), tokens: path.join(dir, "tokens.txt"), dataDir: path.join(dir, "espeak-ng-data") },
            numThreads: THREADS,
            provider: "cpu",
            debug: false,
          },
          maxNumSentences: 1,
        }),
    );
    voice.catch(() => voices.delete(id));
    voices.set(id, voice);
    // Keep only the voices in use loaded.
    for (const old of [...voices.keys()].slice(0, -2)) voices.delete(old);
  }
  return voice;
}

/** 16-bit PCM WAV, playable everywhere. */
function pcm16Wav(samples: Float32Array, rate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => { for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i)); };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return buffer;
}

/** Speaks one piece of text with a voice from LOCAL_VOICES and returns it as a WAV file. */
export async function localSpeak(text: string, voiceId: string, speed: number): Promise<ArrayBuffer> {
  const voice = await loadVoice(voiceId);
  const audio = voice.generate({ text, sid: 0, speed });
  return pcm16Wav(audio.samples, audio.sampleRate);
}

// ---------- listening ----------

const whisperDir = () => modelDir(`sherpa-onnx-whisper-${WHISPER}`, `${RELEASES}/asr-models/sherpa-onnx-whisper-${WHISPER}.tar.bz2`);
// One recogniser is kept, for the language being studied.
let listener: { lang: Lang; ready: Promise<Recognizer> } | undefined;

function loadListener(lang: Lang): Promise<Recognizer> {
  if (listener?.lang !== lang) {
    const ready = whisperDir().then(
      (dir) =>
        new (sherpa().OfflineRecognizer)({
          featConfig: { sampleRate: 16_000, featureDim: 80 },
          modelConfig: {
            whisper: {
              encoder: path.join(dir, `${WHISPER}-encoder.int8.onnx`),
              decoder: path.join(dir, `${WHISPER}-decoder.int8.onnx`),
              language: lang,
              task: "transcribe",
            },
            tokens: path.join(dir, `${WHISPER}-tokens.txt`),
            numThreads: THREADS,
            provider: "cpu",
            debug: false,
          },
        }),
    );
    const mine = { lang, ready };
    ready.catch(() => { if (listener === mine) listener = undefined; });
    listener = mine;
  }
  return listener.ready;
}

export const STT_SAMPLE_RATE = 16_000;

/** Transcribes mono 16 kHz samples spoken in the given language. */
export async function localTranscribe(samples: Float32Array, lang: Lang): Promise<string> {
  const recognizer = await loadListener(lang);
  const stream = recognizer.createStream();
  stream.acceptWaveform({ samples, sampleRate: STT_SAMPLE_RATE });
  recognizer.decode(stream);
  return recognizer.getResult(stream).text.trim();
}

/** Downloads and loads what a conversation will need, so its first sentence is not the slow one. */
export function warmUpLocalSpeech(lang: Lang, voiceId: string | null): void {
  Promise.all([loadListener(lang), voiceId ? loadVoice(voiceId) : null]).then(
    () => console.log(`Voz local pronta (${lang}${voiceId ? `, ${voiceId}` : ""}).`),
    (err) => console.error(err instanceof Error ? err.message : err),
  );
}
