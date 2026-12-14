export type Language = "ru" | "kk" | "en";
export type Tone = "friendly" | "expert" | "playful" | "premium" | "formal";
export type Platform = "instagram" | "telegram" | "tiktok" | "marketplace" | "website";
export type ContentType = "title" | "description" | "posts" | "slogans" | "hashtags";
export type DescriptionLength = "short" | "medium" | "long";

export interface ProductInput {
  name: string;
  category: string;
  features: string;
  audience: string;
  price: number | null;
}

export interface Product extends ProductInput {
  id: number;
  generations_count: number;
  created_at: string;
  updated_at: string;
}

export interface GenerateRequest {
  product_id: number | null;
  product_name: string;
  features: string;
  audience: string;
  extra_notes: string;
  language: Language;
  tone: Tone;
  platform: Platform;
  content_types: ContentType[];
  description_length: DescriptionLength;
  posts_count: number;
  slogans_count: number;
  hashtags_count: number;
}

export interface GeneratedContent {
  title?: string | null;
  description?: string | null;
  posts?: string[] | null;
  slogans?: string[] | null;
  hashtags?: string[] | null;
}

export interface QualityCheck {
  code: string;
  label: string;
  passed: boolean;
  details: string;
}

export interface Generation {
  id: number;
  product_id: number | null;
  product_name: string;
  features: string;
  audience: string;
  extra_notes: string;
  language: Language;
  tone: Tone;
  platform: Platform;
  content_types: ContentType[];
  model: string;
  temperature: number;
  prompt: string;
  status: "success" | "error";
  error_message: string | null;
  result: GeneratedContent | null;
  original: GeneratedContent | null;
  is_edited: boolean;
  quality: QualityCheck[];
  quality_score: number | null;
  latency_ms: number | null;
  prompt_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  rating: number | null;
  created_at: string;
  updated_at: string;
}

export interface GenerationList {
  items: Generation[];
  total: number;
}

export interface AppSettings {
  model: string;
  temperature: number;
  default_language: Language;
  default_tone: Tone;
  default_platform: Platform;
  description_length: DescriptionLength;
  brand_name: string;
  brand_voice: string;
  stop_words: string;
}

export interface SettingsResponse extends AppSettings {
  api_key_configured: boolean;
  api_key_hint: string;
}

export interface GroupStat {
  key: string;
  count: number;
  success: number;
  avg_quality: number | null;
}

export interface Analytics {
  period_days: number;
  period_start: string;
  products_total: number;
  generations_total: number;
  generations_all_time: number;
  success_count: number;
  error_count: number;
  success_rate: number | null;
  avg_latency_ms: number | null;
  median_latency_ms: number | null;
  avg_quality: number | null;
  tokens_total: number;
  avg_tokens: number | null;
  edited_count: number;
  edit_rate: number | null;
  rated_count: number;
  avg_rating: number | null;
  by_day: { date: string; success: number; error: number; avg_latency_ms: number | null }[];
  by_platform: GroupStat[];
  by_tone: GroupStat[];
  by_language: GroupStat[];
  by_model: GroupStat[];
  by_content_type: { key: string; count: number }[];
  quality_checks: { code: string; label: string; total: number; passed: number; pass_rate: number }[];
  top_products: { name: string; count: number }[];
  top_errors: { message: string; count: number }[];
}
