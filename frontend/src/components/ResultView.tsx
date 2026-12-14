// Результат генерации: вкладки по видам контента, редактирование, копирование, скачивание,
// оценка и автоматическая проверка текста.
import { Check, CheckCircle2, Copy, Download, LayoutGrid, Pencil, RotateCcw, ShieldCheck, Star, XCircle } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api";
import { CONTENT_ICON, CONTENT_TONE, PLATFORM_ICON, TONE_ICON } from "../icons";
import { CONTENT_TYPES, LANGUAGES, PLATFORMS, TONES, formatDateTime, formatSeconds } from "../labels";
import type { ContentType, GeneratedContent, Generation } from "../types";
import { useToast } from "./Toast";
import { Badge, Button, PASTEL, QualityRing } from "./ui";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // запасной вариант для браузеров без Clipboard API
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

function CopyButton({ text, label = "Копировать", dark }: { text: string; label?: string; dark?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant={dark ? "dark" : "ghost"}
      icon={done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        }
      }}
    >
      {done ? "Скопировано" : label}
    </Button>
  );
}

const ORDER: ContentType[] = ["title", "description", "posts", "slogans", "hashtags"];

function blockText(key: ContentType, value: string | string[]): string {
  if (key === "hashtags" && Array.isArray(value)) return value.map((h) => `#${h}`).join(" ");
  if (Array.isArray(value)) return value.join("\n\n");
  return value;
}

export function allText(content: GeneratedContent): string {
  return ORDER.filter((k) => content[k])
    .map((k) => `${CONTENT_TYPES[k]}\n${blockText(k, content[k] as string | string[])}`)
    .join("\n\n");
}

function AutoTextarea({ value, onChange, ariaLabel }: { value: string; onChange: (v: string) => void; ariaLabel: string }) {
  return (
    <textarea
      aria-label={ariaLabel}
      className="input min-h-[48px] resize-y leading-relaxed"
      rows={Math.min(12, Math.max(2, Math.ceil(value.length / 75)))}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

type Tab = "all" | ContentType | "quality";

export default function ResultView({ generation, onChange }: { generation: Generation; onChange: (g: Generation) => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<GeneratedContent>(generation.result ?? {});
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<Tab>("all");

  useEffect(() => {
    setDraft(generation.result ?? {});
    setEditing(false);
  }, [generation.id, generation.result]);
  useEffect(() => setTab("all"), [generation.id]);

  const content = editing ? draft : generation.result ?? {};
  const keys = ORDER.filter((k) => content[k] !== undefined && content[k] !== null);
  const failed = generation.quality.filter((c) => !c.passed).length;

  const save = async () => {
    const cleaned: GeneratedContent = { ...draft };
    if (cleaned.hashtags) cleaned.hashtags = cleaned.hashtags.map((h) => h.replace(/^#/, "").trim()).filter(Boolean);
    setSaving(true);
    try {
      onChange(await api.generations.update(generation.id, { result: cleaned }));
      toast("Изменения сохранены");
      setEditing(false);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    try {
      onChange(await api.generations.update(generation.id, { reset_to_original: true }));
      toast("Восстановлен исходный ответ ИИ");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const rate = async (rating: number) => {
    try {
      onChange(await api.generations.update(generation.id, { rating }));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const setField = (key: ContentType, value: string | string[]) => setDraft((d) => ({ ...d, [key]: value }));

  const PIcon = PLATFORM_ICON[generation.platform];
  const TIcon = TONE_ICON[generation.tone];

  const tabs: { id: Tab; label: string; icon: ReactNode; extra?: ReactNode }[] = [
    { id: "all", label: "Все блоки", icon: <LayoutGrid className="size-4" /> },
    ...keys.map((k) => {
      const Icon = CONTENT_ICON[k];
      const v = content[k];
      return { id: k as Tab, label: CONTENT_TYPES[k], icon: <Icon className="size-4" />, extra: Array.isArray(v) ? <span className="tabular text-xs opacity-60">{v.length}</span> : undefined };
    }),
    {
      id: "quality",
      label: "Проверка текста",
      icon: <ShieldCheck className="size-4" />,
      extra: failed ? <span className="rounded-full bg-rose px-1.5 text-[11px] font-semibold text-rose-ink">{failed}</span> : undefined,
    },
  ];

  const renderBlock = (key: ContentType, compact: boolean) => {
    const value = content[key] as string | string[];
    const Icon = CONTENT_ICON[key];
    const tone = PASTEL[CONTENT_TONE[key]];
    return (
      <section key={key} className="card overflow-hidden animate-rise">
        <header className="flex items-center justify-between gap-2 px-5 pt-4">
          <h3 className="flex items-center gap-2.5 text-sm font-semibold">
            <span className={`grid size-7 place-items-center rounded-lg ${tone.bg} ${tone.ink}`}><Icon className="size-4" /></span>
            {CONTENT_TYPES[key]}
            {key === "title" && typeof value === "string" && (
              <span className={`tabular text-xs font-normal ${value.length > 70 ? "text-rose-ink" : "text-mute"}`}>{value.length}/70</span>
            )}
            {key === "description" && typeof value === "string" && (
              <span className="tabular text-xs font-normal text-mute">{value.trim().split(/\s+/).filter(Boolean).length} слов</span>
            )}
          </h3>
          {!editing && <CopyButton text={blockText(key, value)} />}
        </header>
        <div className="px-5 pt-3 pb-5">
          {key === "hashtags" ? (
            editing ? (
              <AutoTextarea
                ariaLabel="Хэштеги"
                value={(value as string[]).map((h) => `#${h}`).join(" ")}
                onChange={(v) => setField("hashtags", v.split(/[\s,]+/).map((h) => h.replace(/^#/, "")).filter(Boolean))}
              />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {(value as string[]).map((h) => (
                  <span key={h} className="rounded-full bg-mint px-3 py-1 text-sm font-medium text-mint-ink">#{h}</span>
                ))}
              </div>
            )
          ) : Array.isArray(value) ? (
            <ol className={compact ? "space-y-3" : "grid gap-3 md:grid-cols-2"}>
              {value.map((item, i) => (
                <li key={i} className={`flex gap-3 rounded-xl ${editing ? "" : "bg-milk p-3.5"}`}>
                  <span className={`tabular grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${tone.bg} ${tone.ink}`}>{i + 1}</span>
                  {editing ? (
                    <AutoTextarea
                      ariaLabel={`${CONTENT_TYPES[key]} ${i + 1}`}
                      value={item}
                      onChange={(v) => setField(key, value.map((x, j) => (j === i ? v : x)))}
                    />
                  ) : (
                    <div className="flex-1">
                      <p className="text-[15px] leading-relaxed whitespace-pre-wrap text-ink">{item}</p>
                      {key === "posts" && (
                        <div className="mt-2 flex items-center justify-between">
                          <span className="tabular text-xs text-mute">{item.length} символов</span>
                          <CopyButton text={item} />
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          ) : editing ? (
            <AutoTextarea ariaLabel={CONTENT_TYPES[key]} value={value} onChange={(v) => setField(key, v)} />
          ) : (
            <p className={`leading-relaxed whitespace-pre-wrap text-ink ${key === "title" ? "font-display text-[19px] font-semibold leading-snug" : "text-[15px]"}`}>{value}</p>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-4">
      {/* Шапка результата */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <QualityRing score={generation.quality_score} />
            <div className="mr-1">
              <p className="text-sm font-semibold">Материал №{generation.id}</p>
              <p className="tabular text-xs text-mute">{formatDateTime(generation.created_at)} · готово за {formatSeconds(generation.latency_ms)}</p>
            </div>
            <Badge tone="brand"><PIcon className="size-3" />{PLATFORMS[generation.platform]}</Badge>
            <Badge><TIcon className="size-3" />{TONES[generation.tone]}</Badge>
            <Badge>{LANGUAGES[generation.language]}</Badge>
            {generation.is_edited && <Badge tone="warning">Отредактировано</Badge>}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {editing ? (
              <>
                <Button size="sm" variant="secondary" onClick={() => { setDraft(generation.result ?? {}); setEditing(false); }}>Отмена</Button>
                <Button size="sm" onClick={save} loading={saving} icon={<Check className="size-3.5" />}>Сохранить</Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="secondary" icon={<Pencil className="size-3.5" />} onClick={() => { setEditing(true); if (tab === "quality") setTab("all"); }}>
                  Редактировать
                </Button>
                {generation.is_edited && (
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="size-3.5" />} onClick={reset}>Исходный вариант</Button>
                )}
                <CopyButton text={allText(generation.result ?? {})} label="Копировать всё" dark />
                <div className="flex items-center rounded-lg border border-line bg-paper p-0.5" aria-label="Скачать">
                  <Download className="mx-1.5 size-3.5 text-mute" aria-hidden="true" />
                  {(["txt", "md", "json"] as const).map((f) => (
                    <a key={f} href={api.generations.exportUrl(generation.id, f)} download className="rounded-md px-2 py-1 text-xs font-semibold text-ink-soft uppercase transition hover:bg-brand-50 hover:text-brand-700">
                      {f}
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        {/* Вкладки */}
        <div className="flex flex-wrap gap-1 border-t border-line bg-milk/60 px-3 py-2" role="tablist" aria-label="Виды контента">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              disabled={editing && t.id === "quality"}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition disabled:opacity-40 ${
                tab === t.id ? "bg-paper font-semibold text-ink shadow-[var(--shadow-soft)]" : "text-mute hover:bg-milk-deep hover:text-ink"
              }`}
            >
              {t.icon}
              {t.label}
              {t.extra}
            </button>
          ))}
        </div>
      </div>

      {/* Содержимое вкладки */}
      {tab === "all" && (
        <div className="grid gap-4">
          {keys.map((k) => (
            <div key={k}>{renderBlock(k, false)}</div>
          ))}
        </div>
      )}
      {keys.includes(tab as ContentType) && renderBlock(tab as ContentType, false)}

      {tab === "quality" && (
        <section className="card animate-rise">
          <div className="flex items-center gap-4 px-5 pt-5">
            <QualityRing score={generation.quality_score} size={56} />
            <div>
              <h3 className="font-display text-base font-semibold">Проверка текста</h3>
              <p className="text-sm text-mute">
                Выполнено требований: {generation.quality.length - failed} из {generation.quality.length}.{" "}
                {failed ? "Отмеченные пункты стоит перечитать перед публикацией." : "Перед публикацией всё равно перечитайте текст — так надёжнее."}
              </p>
            </div>
          </div>
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {generation.quality.map((c) => (
              <li key={c.code} className="flex items-start gap-3 px-5 py-3 text-sm">
                {c.passed ? (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint-ink" aria-label="Пройдено" />
                ) : (
                  <XCircle className="mt-0.5 size-4 shrink-0 text-rose-ink" aria-label="Не пройдено" />
                )}
                <span className="flex-1 text-ink">{c.label}</span>
                {c.details && <span className={`text-xs ${c.passed ? "text-mute" : "font-medium text-rose-ink"}`}>{c.details}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Оценка */}
      <section className="card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="text-sm text-ink-soft">Оцените результат</span>
          <div className="flex" role="radiogroup" aria-label="Оценка результата">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} role="radio" aria-checked={generation.rating === n} aria-label={`${n} из 5`} onClick={() => rate(n)} className="rounded-md p-0.5 transition hover:scale-110">
                <Star className={`size-5 ${generation.rating && n <= generation.rating ? "fill-[#ffc93c] text-[#e6a800]" : "text-line"}`} />
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-mute">Оценки помогают понять, какие настройки дают лучшие тексты — смотрите раздел «Аналитика».</p>
      </section>
    </div>
  );
}
