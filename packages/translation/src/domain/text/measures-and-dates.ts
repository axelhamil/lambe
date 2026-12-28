const COMPACT_UNITS = "k|K|M|x|s|m|h|d|w|mo|y";

const UNITS = [
  "[kKMGTP]i?[Bb]|[kKMG]?bps|[KMG]b/s|[kKMG]B/s",
  "ns|µs|μs|ms|s|min|h",
  "px|rem|em|pt|dpi|fps",
  "nm|µm|μm|mm|cm|m|km|km/h|mg|g|kg|ml|mL|cl|cL|L",
  "Hz|kHz|MHz|GHz|mW|W|kW|MW|kWh|mAh|V|°C|°F",
  "EUR|USD|GBP",
  "k|K|M",
].join("|");

const MONTHS = "Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec";

const NUMBER = "[+~±<>≈-]?\\d+(?:[.,\\s]\\d+)*";

const START = "(?<![\\p{L}\\p{N}_])";

const END = "(?![\\p{L}\\p{N}_/-])";

const PHRASES = [
  `(?:${MONTHS})\\.?\\s\\d{1,2}(?:,?\\s\\d{4})?`,
  `\\d{1,2}\\s(?:${MONTHS})\\.?(?:\\s\\d{4})?`,
  `${NUMBER}(?:${COMPACT_UNITS})`,
  `${NUMBER}\\s?(?:${UNITS})`,
].map((phrase) => new RegExp(`${START}(?:${phrase})${END}`, "gu"));

export function withoutMeasuresAndDates(text: string): string {
  return PHRASES.reduce((left, phrase) => left.replace(phrase, " "), text);
}
