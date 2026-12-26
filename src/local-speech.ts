// Free speech engines that run on this machine: Kokoro for the tutor's voice, Whisper for listening.
// The models are downloaded once (about 170 MB together) the first time they are used.

import { pipeline } from "@huggingface/transformers";
import { KokoroTTS } from "kokoro-js";

const TTS_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const STT_MODEL = process.env.LOCAL_STT_MODEL ?? "onnx-community/whisper-base.en";
export const STT_SAMPLE_RATE = 16_000;

const NAMED: Record<string, string> = { a: "americana", b: "britânica" };
const VOICE_IDS = [
  "af_heart", "af_bella", "af_nicole", "af_sarah", "af_aoede", "af_kore", "af_nova", "af_sky",
  "am_michael", "am_fenrir", "am_puck", "am_adam", "am_eric", "am_liam",
  "bf_emma", "bf_isabella", "bf_alice", "bf_lily",
  "bm_george", "bm_fable", "bm_daniel", "bm_lewis",
] as const;

export const LOCAL_VOICES = VOICE_IDS.map((id) => ({
  id,
  name: id.slice(3, 4).toUpperCase() + id.slice(4),
  accent: NAMED[id[0]!]!,
  gender: id[1] === "f" ? "feminina" : "masculina",
}));

export function isLocalVoice(id: string): id is (typeof VOICE_IDS)[number] {
  return (VOICE_IDS as readonly string[]).includes(id);
}

let tts: Promise<KokoroTTS> | undefined;
function loadTts(): Promise<KokoroTTS> {
  tts ??= KokoroTTS.from_pretrained(TTS_MODEL, { dtype: "q8", device: "cpu" }).catch((err) => {
    tts = undefined; // let the next request try again
    throw err;
  });
  return tts;
}

type Transcriber = (audio: Float32Array) => Promise<{ text: string } | { text: string }[]>;
let stt: Promise<Transcriber> | undefined;
function loadStt(): Promise<Transcriber> {
  stt ??= (pipeline("automatic-speech-recognition", STT_MODEL, { dtype: "q8", device: "cpu" }) as unknown as Promise<Transcriber>).catch((err) => {
    stt = undefined;
    throw err;
  });
  return stt;
}

/** 16-bit PCM WAV: half the size of the float format and playable everywhere. */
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

// One synthesis at a time: sentences of a reply come out in order and do not fight for the CPU.
let speaking: Promise<unknown> = Promise.resolve();

/** Speaks one piece of text and returns it as a WAV file. */
export function localSpeak(text: string, voice: (typeof VOICE_IDS)[number], speed: number): Promise<ArrayBuffer> {
  const job = speaking.then(async () => {
    const engine = await loadTts();
    const audio = await engine.generate(text, { voice, speed });
    return pcm16Wav(audio.audio, audio.sampling_rate);
  });
  speaking = job.catch(() => {});
  return job;
}

/** Transcribes mono 16 kHz samples. */
export async function localTranscribe(samples: Float32Array): Promise<string> {
  const transcribe = await loadStt();
  const result = await transcribe(samples);
  return (Array.isArray(result) ? result.map((part) => part.text).join(" ") : result.text).trim();
}

/** Loads both models in the background so the first sentence of a conversation is not the slow one. */
export function warmUpLocalSpeech(): void {
  Promise.all([loadTts(), loadStt()]).then(
    () => console.log("Voz local pronta (Kokoro + Whisper)."),
    (err) => console.error("Não consegui carregar a voz local:", err instanceof Error ? err.message : err),
  );
}
