// Студия генерации: параметры слева, результат справа.
import { Loader2, Minus, Plus, RefreshCw, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api";
import ResultView from "../components/ResultView";
import { useToast } from "../components/Toast";
import { Button, ChipGroup, ErrorBox, PASTEL } from "../components/ui";
import { CONTENT_ICON, CONTENT_TONE, PLATFORM_ICON, TONE_ICON } from "../icons";
import { ALL_CONTENT_TYPES, CONTENT_TYPES, DESCRIPTION_LENGTHS, LANGUAGES, PLATFORMS, TONES } from "../labels";
import type { ContentType, GenerateRequest, Generation, Language, Platform, Product, Tone } from "../types";

const EMPTY: GenerateRequest = {
  product_id: null,
  product_name: "",
  features: "",
  audience: "",
  extra_notes: "",
  language: "ru",
  tone: "friendly",
  platform: "instagram",
  content_types: [...ALL_CONTENT_TYPES],
  description_length: "medium",
  posts_count: 3,
  slogans_count: 3,
  hashtags_count: 8,
};

type Errors = Partial<Record<"product_name" | "features" | "audience" | "content_types", string>>;

// Проверка на клиенте повторяет правила сервера — ошибку видно сразу, без запроса.
function validate(f: GenerateRequest): Errors {
  const e: Errors = {};
  if (f.product_name.trim().length < 2) e.product_name = "Укажите название (минимум 2 символа)";
  if (f.features.trim().length < 10) e.features = "Опишите характеристики подробнее (минимум 10 символов)";
  if (f.audience.trim().length < 3) e.audience = "Укажите целевую аудиторию";
  if (f.content_types.length === 0) e.content_types = "Выберите хотя бы один вид контента";
  return e;
}

const COUNT_FIELD: Partial<Record<ContentType, { key: "posts_count" | "slogans_count" | "hashtags_count"; min: number; max: number }>> = {
  posts: { key: "posts_count", min: 1, max: 5 },
  slogans: { key: "slogans_count", min: 1, max: 5 },
  hashtags: { key: "hashtags_count", min: 3, max: 15 },
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-3 border-t border-line px-5 py-5 first:border-t-0">
      <p className="section-title">{title}</p>
      {children}
    </div>
  );
}

export default function Generator() {
  const toast = useToast();
  const [params] = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [form, setForm] = useState<GenerateRequest>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [apiError, setApiError] = useState("");
  const [result, setResult] = useState<Generation | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    Promise.all([api.products.list(), api.settings.get()])
      .then(([list, s]) => {
        setProducts(list);
        const p = list.find((x) => x.id === Number(params.get("product")));
        const requested = (params.get("types") ?? "").split(",").filter((t): t is ContentType => (ALL_CONTENT_TYPES as string[]).includes(t));
        setForm((f) => ({
          ...f,
          language: s.default_language,
          tone: s.default_tone,
          platform: s.default_platform,
          description_length: s.description_length,
          ...(requested.length ? { content_types: requested } : {}),
          ...(p ? { product_id: p.id, product_name: p.name, features: p.features, audience: p.audience } : {}),
        }));
      })
      .catch((e) => setApiError((e as Error).message));
    return () => window.clearInterval(timer.current);
  }, [params]);

  const set = <K extends keyof GenerateRequest>(key: K, value: GenerateRequest[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const pickProduct = (id: string) => {
    const p = products.find((x) => x.id === Number(id));
    if (!p) {
      setForm((f) => ({ ...f, product_id: null }));
      return;
    }
    setForm((f) => ({ ...f, product_id: p.id, product_name: p.name, features: p.features, audience: p.audience || f.audience }));
    setErrors({});
  };

  const toggleType = (t: ContentType) =>
    set("content_types", form.content_types.includes(t) ? form.content_types.filter((x) => x !== t) : ALL_CONTENT_TYPES.filter((x) => x === t || form.content_types.includes(x)));

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length) return;
    setApiError("");
    setLoading(true);
    setElapsed(0);
    const started = Date.now();
    timer.current = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 250);
    try {
      const g = await api.generations.create(form);
      setResult(g);
      toast(`Готово за ${((Date.now() - started) / 1000).toFixed(1)} с`);
    } catch (err) {
      const msg = (err as Error).message;
      setApiError(err instanceof ApiError && err.generationId ? `${msg} Попытка сохранена в истории (№${err.generationId}).` : msg);
    } finally {
      window.clearInterval(timer.current);
      setLoading(false);
    }
  };

  const err = (k: keyof Errors) => errors[k] && <p className="mt-1.5 text-xs font-medium text-rose-ink">{errors[k]}</p>;

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      {/* ===== Параметры ===== */}
      <form onSubmit={submit} noValidate className="card animate-rise">
        <div className="flex items-center gap-3 rounded-t-[var(--radius-xl2)] bg-ink px-5 py-4 text-white">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-600"><Wand2 className="size-4" /></span>
          <div>
            <h1 className="font-display text-lg leading-tight font-semibold">Студия генерации</h1>
            <p className="text-xs text-white/65">Опишите товар — получите готовые тексты</p>
          </div>
        </div>

        <Section title="Товар">
          <select id="product" aria-label="Товар из каталога" className="input" value={form.product_id ?? ""} onChange={(e) => pickProduct(e.target.value)}>
            <option value="">Ввести данные вручную</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div>
            <label className="label" htmlFor="name">Название *</label>
            <input id="name" className={`input ${errors.product_name ? "input-error" : ""}`} value={form.product_name} maxLength={150}
              onChange={(e) => set("product_name", e.target.value)} placeholder="Например: Термокружка «Горный ветер» 450 мл" aria-invalid={Boolean(errors.product_name)} />
            {err("product_name")}
          </div>
          <div>
            <label className="label" htmlFor="features">Характеристики и преимущества *</label>
            <textarea id="features" rows={4} maxLength={2000} className={`input resize-y ${errors.features ? "input-error" : ""}`} value={form.features}
              onChange={(e) => set("features", e.target.value)} placeholder="Материал, размеры, свойства, гарантия…" aria-invalid={Boolean(errors.features)} />
            {errors.features ? err("features") : <p className="hint">Тексты строятся только на этих фактах — ничего лишнего о товаре не появится.</p>}
          </div>
        </Section>

        <Section title="Аудитория и детали">
          <div>
            <label className="label" htmlFor="audience">Целевая аудитория *</label>
            <input id="audience" className={`input ${errors.audience ? "input-error" : ""}`} value={form.audience} maxLength={300}
              onChange={(e) => set("audience", e.target.value)} placeholder="Студенты и офисные сотрудники, 20–35 лет" aria-invalid={Boolean(errors.audience)} />
            {err("audience")}
          </div>
          <div>
            <label className="label" htmlFor="notes">Дополнительно</label>
            <input id="notes" className="input" value={form.extra_notes} maxLength={500} onChange={(e) => set("extra_notes", e.target.value)} placeholder="Акция, сезон, особенности — необязательно" />
          </div>
        </Section>

        <Section title="Стиль">
          <div>
            <p className="label">Язык</p>
            <ChipGroup<Language> label="Язык" value={form.language} onChange={(v) => set("language", v)}
              options={(Object.keys(LANGUAGES) as Language[]).map((k) => ({ value: k, label: LANGUAGES[k] }))} />
          </div>
          <div>
            <p className="label">Тональность</p>
            <ChipGroup<Tone> label="Тональность" value={form.tone} onChange={(v) => set("tone", v)}
              options={(Object.keys(TONES) as Tone[]).map((k) => { const I = TONE_ICON[k]; return { value: k, label: TONES[k], icon: <I className="size-3.5" /> }; })} />
          </div>
          <div>
            <p className="label">Площадка</p>
            <ChipGroup<Platform> label="Площадка" value={form.platform} onChange={(v) => set("platform", v)}
              options={(Object.keys(PLATFORMS) as Platform[]).map((k) => { const I = PLATFORM_ICON[k]; return { value: k, label: PLATFORMS[k], icon: <I className="size-3.5" /> }; })} />
          </div>
        </Section>

        <Section title={`Что создать · выбрано ${form.content_types.length} из 5`}>
          <div className="space-y-1.5" role="group" aria-label="Виды контента">
            {ALL_CONTENT_TYPES.map((t) => {
              const Icon = CONTENT_ICON[t];
              const tone = PASTEL[CONTENT_TONE[t]];
              const on = form.content_types.includes(t);
              const cf = COUNT_FIELD[t];
              return (
                <div key={t} className={`flex items-center gap-3 rounded-xl border px-3 py-2 transition ${on ? "border-brand-200 bg-brand-50/60" : "border-line bg-paper"}`}>
                  <button type="button" role="checkbox" aria-checked={on} onClick={() => toggleType(t)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg transition ${on ? `${tone.bg} ${tone.ink}` : "bg-milk-deep text-mute"}`}><Icon className="size-4" /></span>
                    <span className={`text-sm ${on ? "font-semibold text-ink" : "text-ink-soft"}`}>{CONTENT_TYPES[t]}</span>
                  </button>
                  {on && cf && (
                    <div className="flex items-center gap-1" aria-label={`Количество: ${CONTENT_TYPES[t]}`}>
                      <button type="button" className="grid size-7 place-items-center rounded-lg text-mute hover:bg-paper hover:text-ink disabled:opacity-30" aria-label="Меньше"
                        disabled={form[cf.key] <= cf.min} onClick={() => set(cf.key, form[cf.key] - 1)}><Minus className="size-3.5" /></button>
                      <span className="tabular w-5 text-center text-sm font-semibold">{form[cf.key]}</span>
                      <button type="button" className="grid size-7 place-items-center rounded-lg text-mute hover:bg-paper hover:text-ink disabled:opacity-30" aria-label="Больше"
                        disabled={form[cf.key] >= cf.max} onClick={() => set(cf.key, form[cf.key] + 1)}><Plus className="size-3.5" /></button>
                    </div>
                  )}
                  <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-md border transition ${on ? "border-brand-600 bg-brand-600" : "border-line"}`}>
                    {on && <svg viewBox="0 0 12 12" className="size-3 text-white"><path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                  </span>
                </div>
              );
            })}
          </div>
          {err("content_types")}
          {form.content_types.includes("description") && (
            <div>
              <label className="label" htmlFor="dlen">Объём описания</label>
              <select id="dlen" className="input" value={form.description_length} onChange={(e) => set("description_length", e.target.value as GenerateRequest["description_length"])}>
                {Object.entries(DESCRIPTION_LENGTHS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          )}
        </Section>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-b-[var(--radius-xl2)] border-t border-line bg-paper/95 px-5 py-4 backdrop-blur">
          <Button type="submit" size="lg" loading={loading} icon={<Sparkles className="size-4" />} className="flex-1">
            {loading ? `Генерация… ${elapsed} с` : "Сгенерировать"}
          </Button>
          {result && !loading && (
            <Button type="button" size="lg" variant="secondary" icon={<RefreshCw className="size-4" />} onClick={() => submit()}>Ещё вариант</Button>
          )}
        </div>
      </form>

      {/* ===== Результат ===== */}
      <div className="min-w-0 space-y-4">
        {apiError && <ErrorBox message={apiError} onRetry={() => submit()} />}

        {loading && (
          <div className="card flex items-center gap-4 p-5 animate-pop" aria-busy="true">
            <span className="relative grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">
              <Loader2 className="size-5 animate-spin" />
            </span>
            <div>
              <p className="font-semibold">Пишем тексты · <span className="tabular">{elapsed} с</span></p>
              <p className="text-sm text-mute">Затем сервер разберёт ответ и выполнит автоматические проверки.</p>
            </div>
          </div>
        )}

        {result ? (
          <div className={`transition ${loading ? "pointer-events-none opacity-45" : ""}`}>
            <ResultView generation={result} onChange={setResult} />
          </div>
        ) : (
          !loading && (
            <section className="card overflow-hidden animate-rise">
              <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
                <div>
                  <h2 className="font-display text-[clamp(22px,2.4vw,30px)] leading-tight font-semibold">Результат появится здесь</h2>
                  <p className="mt-3 text-[15px] leading-relaxed text-mute">
                    Каждый вид контента откроется на отдельной вкладке. Тексты можно править, копировать и скачивать, а вкладка «Качество» покажет итоги автопроверок.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2" aria-hidden="true">
                  {ALL_CONTENT_TYPES.map((t, i) => {
                    const Icon = CONTENT_ICON[t];
                    const tone = PASTEL[CONTENT_TONE[t]];
                    const on = form.content_types.includes(t);
                    return (
                      <div key={t} className={`flex items-center gap-2 rounded-xl p-3 text-sm transition ${on ? `${tone.bg} ${tone.ink}` : "bg-milk text-mute/60"} ${i === 0 ? "col-span-2" : ""}`}>
                        <Icon className="size-4" />
                        {CONTENT_TYPES[t]}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )
        )}
      </div>
    </div>
  );
}
