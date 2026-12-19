#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { createInterface, type Interface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { checkComputerName } from "./computer-name.ts";

const files: readonly (readonly [string, string])[] = [
  ["AGENTS.md", ".agents/AGENTS.md"],
  ["AGENTS.md", ".agents/CLAUDE.md"],
  ["AGENTS.md", ".claude/AGENTS.md"],
  ["AGENTS.md", ".claude/CLAUDE.md"],
  ["AGENTS.md", ".codex/AGENTS.md"],
  ["AGENTS.md", ".codex/CLAUDE.md"],
  [
    "agents/skills/user-skill-test-agents/SKILL.md",
    ".agents/skills/user-skill-test-agents/SKILL.md",
  ],
  ["bin/up", ".local/bin/up"],
  ["claude/settings.json", ".claude/settings.json"],
  [
    "claude/skills/user-skill-test-claude/SKILL.md",
    ".claude/skills/user-skill-test-claude/SKILL.md",
  ],
  ["claude/skills/wrap-up/SKILL.md", ".claude/skills/wrap-up/SKILL.md"],
  [
    "codex/skills/user-skill-test-codex/SKILL.md",
    ".codex/skills/user-skill-test-codex/SKILL.md",
  ],
  [
    "codex/skills/wrap-up/agents/openai.yaml",
    ".codex/skills/wrap-up/agents/openai.yaml",
  ],
  ["codex/skills/wrap-up/SKILL.md", ".codex/skills/wrap-up/SKILL.md"],
];

const settingsFile = "claude/settings.json";

/** Top-level settings that tools write on their own. They stay out of the repository. */
const ignoredSettings = ["enabledPlugins", "extraKnownMarketplaces", "hooks"];

/** Format settings with sorted keys, so two files that differ only in key order give the same text. */
function formatSettings(settings: object) {
  function sortKeys(_key: string, value: unknown) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      return value;
    }
    const entries = Object.entries(value);
    return Object.fromEntries(entries.sort(([a], [b]) => a.localeCompare(b)));
  }
  return `${JSON.stringify(settings, sortKeys, 2)}\n`;
}

/** Read the text to compare. Settings are formatted and leave out the ignored settings. */
function readText(path: string, isSettings: boolean) {
  const text = readFileSync(path, "utf8");
  if (!isSettings) return text;
  const settings = JSON.parse(text);
  for (const key of ignoredSettings) delete settings[key];
  return formatSettings(settings);
}

/** Install the repository settings, keeping the ignored settings that are already installed. */
function installSettings(sourcePath: string, target: string) {
  const settings = JSON.parse(readFileSync(sourcePath, "utf8"));
  const installed = JSON.parse(readFileSync(target, "utf8"));
  for (const key of ignoredSettings) settings[key] = installed[key];
  writeFileSync(target, formatSettings(settings));
}

if (process.argv.length > 3) {
  throw new Error("Usage: ./install.ts [destination-directory]");
}

const sourceRoot = dirname(fileURLToPath(import.meta.url));
const destinationRoot = resolve(process.argv[2] ?? homedir());

type Resolution = "target" | "source";

const choices: Partial<Record<string, Resolution>> = {
  t: "target",
  s: "source",
};

type Prompter = {
  readonly rl: Interface;
  readonly lines: AsyncIterator<string>;
};

// Piped input is read line by line. Created on the first prompt so runs without differences never touch stdin.
let prompter: Prompter | undefined;

/** Open stdin for line reading. The iterator buffers piped lines and reports end of input as done. */
function openPrompter(): Prompter {
  const rl = createInterface({ input: process.stdin });
  return { rl, lines: rl[Symbol.asyncIterator]() };
}

/** Read one line of piped input. Resolves to null at end of input. */
async function readLine(): Promise<string | null> {
  prompter ??= openPrompter();
  const { value, done } = await prompter.lines.next();
  return done ? null : value;
}

/** Read one keypress from the terminal. Raw mode must already be on. Resolves to null on Ctrl+C. */
function readKey(): Promise<string | null> {
  return new Promise((resolve) => {
    process.stdin.once("data", (chunk: Buffer) => {
      process.stdin.pause();
      const key = chunk.toString();
      resolve(key === "\u0003" ? null : key);
    });
    process.stdin.resume();
  });
}

/** Ask how to resolve a file that differs. Keys other than t and s are ignored. Null means abort. */
async function ask(): Promise<Resolution | null> {
  const tty = process.stdin.isTTY;
  // Raw mode goes on before the prompt so an early keypress is neither echoed nor held back by the terminal.
  if (tty) process.stdin.setRawMode(true);
  process.stdout.write("Write [t]arget or [s]ource? ");
  while (true) {
    const answer = await (tty ? readKey() : readLine());
    const resolution =
      answer === null ? null : choices[answer.trim().toLowerCase()];
    if (resolution === undefined) continue;
    if (tty) process.stdin.setRawMode(false);
    console.log(resolution ?? "");
    return resolution;
  }
}

/** Print a unified diff from the installed text to the repository copy, so it reads as what writing the target changes. */
function showDiff(
  sourcePath: string,
  installedText: string,
  source: string,
  target: string,
) {
  const labels = ["-L", `installed: ${target}`, "-L", `repo: ${source}`];
  // The "-" makes diff read the installed text from stdin.
  spawnSync("diff", ["-u", ...labels, "-", sourcePath], {
    input: installedText,
    stdio: ["pipe", "inherit", "inherit"],
  });
}

for (const [source, destination] of files) {
  const sourcePath = resolve(sourceRoot, source);
  const target = resolve(destinationRoot, destination);

  if (!existsSync(target)) {
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(sourcePath, target);
    console.log(`Copied ${source} to ${target}`);
    continue;
  }

  const isSettings = source === settingsFile;
  const installedText = readText(target, isSettings);

  if (readText(sourcePath, isSettings) === installedText) {
    console.log(`Unchanged ${source}`);
    continue;
  }

  console.log(`\n${source} differs from ${target}`);
  showDiff(sourcePath, installedText, source, target);
  const resolution = await ask();

  if (resolution === null) {
    console.log(
      "Aborted. Fix the difference by hand and run the installer again.",
    );
    process.exitCode = 1;
    break;
  }

  if (resolution === "target") {
    if (isSettings) installSettings(sourcePath, target);
    else copyFileSync(sourcePath, target);
    console.log(`Wrote ${target}`);
  } else {
    writeFileSync(sourcePath, installedText);
    console.log(`Wrote ${source}`);
  }
}

prompter?.rl.close();

if (process.exitCode === undefined) checkComputerName();
