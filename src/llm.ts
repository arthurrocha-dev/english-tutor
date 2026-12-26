import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

export type Turn = { role: "user" | "assistant"; content: string };
export type Effort = "low" | "medium" | "high";

export class LlmError extends Error {}

const model = () => process.env.TUTOR_MODEL ?? "claude-opus-5-5";

/** "api" calls the Claude API with a key; "cli" runs the local Claude Code CLI on the user's subscription. */
export function backend(): "api" | "cli" {
  const forced = process.env.TUTOR_BACKEND;
  if (forced === "api" || forced === "cli") return forced;
  return process.env.ANTHROPIC_API_KEY ? "api" : "cli";
}

export function streamReply(opts: { system: string; history: Turn[]; startMarker: string; signal: AbortSignal }): AsyncGenerator<string> {
  return backend() === "api" ? apiStream(opts) : cliStream(opts);
}

export function structured<S extends z.ZodType>(opts: { system: string; user: string; schema: S; effort: Effort }): Promise<z.infer<S> | null> {
  return backend() === "api" ? apiStructured(opts) : cliStructured(opts);
}

// ---------- Claude API ----------

let client: Anthropic | undefined;
const anthropic = () => (client ??= new Anthropic());

async function* apiStream(opts: { system: string; history: Turn[]; startMarker: string; signal: AbortSignal }): AsyncGenerator<string> {
  const reply = anthropic().beta.messages.stream(
    {
      model: model(),
      max_tokens: 16000,
      system: opts.system,
      // The tutor speaks first, so every conversation opens with a fixed start marker.
      messages: [{ role: "user", content: opts.startMarker }, ...opts.history],
      output_config: { effort: "low" },
      // If a safety classifier declines the turn, the API re-runs it on Anthropic's recommended fallback model.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    },
    { signal: opts.signal },
  );
  for await (const event of reply) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") yield event.delta.text;
  }
  const final = await reply.finalMessage();
  if (final.stop_reason === "refusal") {
    throw new LlmError("O modelo recusou esta resposta. Tente reformular ou mudar de assunto.");
  }
}

async function apiStructured<S extends z.ZodType>(opts: { system: string; user: string; schema: S; effort: Effort }): Promise<z.infer<S> | null> {
  const res = await anthropic().messages.parse({
    model: model(),
    max_tokens: 16000,
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
    output_config: { effort: opts.effort, format: zodOutputFormat(opts.schema) },
  });
  return res.parsed_output ?? null;
}

// ---------- Claude Code CLI ----------

// The CLI runs in an empty directory so it picks up no project instructions or files.
const cliCwd = path.join(os.tmpdir(), "english-tutor-cli");

function runCli(args: string[], prompt: string, signal?: AbortSignal) {
  mkdirSync(cliCwd, { recursive: true });
  const env = { ...process.env };
  // Without these the CLI authenticates with the Claude subscription login.
  delete env.ANTHROPIC_API_KEY;
  delete env.ANTHROPIC_AUTH_TOKEN;
  if (process.env.CLAUDE_HOME) env.HOME = process.env.CLAUDE_HOME;

  const child = spawn(
    process.env.CLAUDE_BIN ?? "claude",
    ["-p", ...args, "--tools", "", "--no-session-persistence", "--strict-mcp-config", "--disable-slash-commands", "--model", model()],
    { cwd: cliCwd, env, stdio: ["pipe", "pipe", "pipe"], signal },
  );
  let stderr = "";
  child.stderr.on("data", (chunk) => (stderr += chunk));
  const exited = new Promise<void>((resolve, reject) => {
    child.on("error", (err: NodeJS.ErrnoException) => {
      if (err.name === "AbortError") resolve();
      else if (err.code === "ENOENT") reject(new LlmError("Não encontrei o comando `claude`. Instale o Claude Code ou defina CLAUDE_BIN no .env."));
      else reject(new LlmError(`Falha ao executar o Claude CLI: ${err.message}`));
    });
    child.on("close", () => resolve());
  });
  // Surface spawn failures even if the caller is still reading stdout.
  exited.catch(() => {});
  child.stdin.on("error", () => {});
  child.stdin.end(prompt);
  return { child, exited, stderr: () => stderr.trim() };
}

type CliResult = { type: "result"; is_error?: boolean; result?: string; structured_output?: unknown };

function cliFailure(result: CliResult | undefined, stderr: string): LlmError {
  const detail = result?.result || stderr || "o processo terminou sem resposta";
  return new LlmError(`Claude CLI: ${detail.slice(0, 400)}`);
}

function flatten(history: Turn[], startMarker: string): string {
  if (!history.length) return startMarker;
  const lines = history.map((t) => `${t.role === "user" ? "Learner" : "Tutor"}: ${t.content}`).join("\n");
  return `The conversation so far:\n\n${lines}\n\nWrite the tutor's next line only, with no speaker label.`;
}

async function* cliStream(opts: { system: string; history: Turn[]; startMarker: string; signal: AbortSignal }): AsyncGenerator<string> {
  const run = runCli(
    ["--system-prompt", opts.system, "--output-format", "stream-json", "--include-partial-messages", "--verbose", "--effort", "low"],
    flatten(opts.history, opts.startMarker),
    opts.signal,
  );
  let result: CliResult | undefined;
  for await (const line of createInterface({ input: run.child.stdout })) {
    let msg: any;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.type === "stream_event" && msg.event?.type === "content_block_delta" && msg.event.delta?.type === "text_delta") {
      yield msg.event.delta.text as string;
    } else if (msg.type === "result") {
      result = msg;
    }
  }
  await run.exited;
  if (opts.signal.aborted) return;
  if (!result || result.is_error) throw cliFailure(result, run.stderr());
}

async function cliStructured<S extends z.ZodType>(opts: { system: string; user: string; schema: S; effort: Effort }): Promise<z.infer<S> | null> {
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(opts.schema) as Record<string, unknown>;
  const run = runCli(
    ["--system-prompt", opts.system, "--json-schema", JSON.stringify(jsonSchema), "--output-format", "json", "--effort", opts.effort],
    opts.user,
  );
  let stdout = "";
  run.child.stdout.on("data", (chunk) => (stdout += chunk));
  await run.exited;
  let result: CliResult | undefined;
  try {
    const parsed = JSON.parse(stdout);
    result = Array.isArray(parsed) ? parsed.at(-1) : parsed;
  } catch {
    // handled below
  }
  if (!result || result.is_error) throw cliFailure(result, run.stderr());
  const checked = opts.schema.safeParse(result.structured_output);
  return checked.success ? checked.data : null;
}
