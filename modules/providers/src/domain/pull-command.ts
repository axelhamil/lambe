export function pullCommand(model: string): string {
  return `ollama pull ${model}`;
}
