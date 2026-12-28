import { Option } from "@lambe/kernel/option";

export type FixNote = "linuxEdit" | "macosRestart" | "windowsRestart";

export type FixStep =
  { kind: "command"; text: string } | { kind: "note"; note: FixNote; line: Option<string> };

export interface FixGuide {
  os: "linux" | "macos" | "windows";
  steps: FixStep[];
}

const command = (text: string): FixStep => ({ kind: "command", text });

const note = (fix: FixNote, line = Option.none<string>()): FixStep => ({
  kind: "note",
  note: fix,
  line,
});

const PARALLEL_REPLIES = "4";

function ollamaVariableFix(name: string, value: string): FixGuide[] {
  return [
    {
      os: "linux",
      steps: [
        command("sudo systemctl edit ollama"),
        note("linuxEdit", Option.some(`Environment="${name}=${value}"`)),
        command("sudo systemctl restart ollama"),
      ],
    },
    {
      os: "macos",
      steps: [command(`launchctl setenv ${name} "${value}"`), note("macosRestart")],
    },
    {
      os: "windows",
      steps: [command(`setx ${name} "${value}"`), note("windowsRestart")],
    },
  ];
}

export const ollamaOriginsFix = (origin: string): FixGuide[] =>
  ollamaVariableFix("OLLAMA_ORIGINS", origin);

export const ollamaParallelFix = (): FixGuide[] =>
  ollamaVariableFix("OLLAMA_NUM_PARALLEL", PARALLEL_REPLIES);
