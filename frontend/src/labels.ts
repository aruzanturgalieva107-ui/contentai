import type { ContentType, DescriptionLength, Language, Platform, Tone } from "./types";

export const LANGUAGES: Record<Language, string> = { ru: "Русский", kk: "Қазақша", en: "English" };

export const TONES: Record<Tone, string> = {
  friendly: "Дружелюбный",
  expert: "Экспертный",
  playful: "Дерзкий и шутливый",
  premium: "Премиальный",
  formal: "Официальный",
};

export const PLATFORMS: Record<Platform, string> = {
  instagram: "Instagram",
  telegram: "Telegram",
  tiktok: "TikTok",
  marketplace: "Маркетплейс",
  website: "Сайт магазина",
};

export const CONTENT_TYPES: Record<ContentType, string> = {
  title: "SEO-заголовок",
  description: "Описание товара",
  posts: "Рекламные посты",
  slogans: "Слоганы",
  hashtags: "Хэштеги",
};

export const DESCRIPTION_LENGTHS: Record<DescriptionLength, string> = {
  short: "Короткое (40–60 слов)",
  medium: "Среднее (60–90 слов)",
  long: "Подробное (100–150 слов)",
};

export const ALL_CONTENT_TYPES = Object.keys(CONTENT_TYPES) as ContentType[];

export function labelFor(group: "platform" | "tone" | "language" | "content", key: string): string {
  const map: Record<string, Record<string, string>> = {
    platform: PLATFORMS,
    tone: TONES,
    language: LANGUAGES,
    content: CONTENT_TYPES,
  };
  return map[group][key] ?? key;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatDay(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "short" });
}

export function formatNumber(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined) return "—";
  return n.toLocaleString("ru-RU", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function formatSeconds(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return "—";
  return `${(ms / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} с`;
}

export function formatPrice(p: number | null): string {
  if (p === null) return "—";
  return `${p.toLocaleString("ru-RU")} ₸`;
}
