// Иконки Lucide для типов контента, площадок и тональностей.
import {
  AlignLeft, Briefcase, Gem, GraduationCap, Globe, Hash, Instagram, Megaphone,
  Music2, Quote, Send, ShoppingBag, Smile, Type, Zap, type LucideIcon,
} from "lucide-react";
import type { Pastel } from "./components/ui";
import type { ContentType, Platform, Tone } from "./types";

export const CONTENT_ICON: Record<ContentType, LucideIcon> = {
  title: Type,
  description: AlignLeft,
  posts: Megaphone,
  slogans: Quote,
  hashtags: Hash,
};

export const CONTENT_TONE: Record<ContentType, Pastel> = {
  title: "lilac",
  description: "sky",
  posts: "peach",
  slogans: "butter",
  hashtags: "mint",
};

export const CONTENT_HINT: Record<ContentType, string> = {
  title: "До 70 символов, с названием и главной выгодой",
  description: "Продающий текст под аудиторию",
  posts: "Несколько вариантов под площадку",
  slogans: "Короткие фразы до 8 слов",
  hashtags: "Релевантные теги без символа #",
};

export const PLATFORM_ICON: Record<Platform, LucideIcon> = {
  instagram: Instagram,
  telegram: Send,
  tiktok: Music2,
  marketplace: ShoppingBag,
  website: Globe,
};

export const TONE_ICON: Record<Tone, LucideIcon> = {
  friendly: Smile,
  expert: GraduationCap,
  playful: Zap,
  premium: Gem,
  formal: Briefcase,
};
