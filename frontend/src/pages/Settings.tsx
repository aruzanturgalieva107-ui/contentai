// Настройки пользователя: стиль текстов, значения по умолчанию, голос бренда.
// Модель и ключ ИИ-сервиса задаются только на сервере (переменные окружения / backend/.env)
// и в интерфейсе не показываются. Техническая проверка подключения: POST /api/settings/test.
import { Feather, Lightbulb, Mic2, Save, SlidersHorizontal } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { api } from "../api";
import { useToast } from "../components/Toast";
import { Button, ChipGroup, ErrorBox, PageHeader, Spinner } from "../components/ui";
import { PLATFORM_ICON, TONE_ICON } from "../icons";
import { DESCRIPTION_LENGTHS, LANGUAGES, PLATFORMS, TONES } from "../labels";
import type { AppSettings, Language, Platform, SettingsResponse, Tone } from "../types";

// Понятные пользователю уровни свободы текста → температура модели.
type Style = "strict" | "balanced" | "creative";
const STYLE_TEMPERATURE: Record<Style, number> = { strict: 0.4, balanced: 0.8, creative: 1.2 };
const styleOf = (t: number): Style => (t < 0.6 ? "strict" : t < 1.0 ? "balanced" : "creative");

function Section({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <section className="card grid gap-5 p-5 md:grid-cols-[220px_minmax(0,1fr)] md:p-6 animate-rise">
      <div>
        <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">{icon}</span>
        <h2 className="mt-3 font-display text-base font-semibold">{title}</h2>
        <p className="mt-1 text-sm leading-relaxed text-mute">{text}</p>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export default function Settings() {
  const toast = useToast();
  const [s, setS] = useState<SettingsResponse | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.settings.get().then(setS).catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorBox message={error} />;
  if (!s) return <Spinner />;

  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => setS({ ...s, [k]: v });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { api_key_configured: _a, api_key_hint: _b, ...data } = s;
      setS(await api.settings.save(data));
      toast("Настройки сохранены");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Настройки" description="Стиль текстов, параметры по умолчанию и голос вашего бренда." />
      <form onSubmit={save} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Section icon={<Feather className="size-5" />} title="Стиль текстов" text="Насколько свободно и образно писать тексты.">
            <ChipGroup<Style>
              label="Стиль текстов"
              value={styleOf(s.temperature)}
              onChange={(v) => set("temperature", STYLE_TEMPERATURE[v])}
              options={[
                { value: "strict", label: "Сдержанно" },
                { value: "balanced", label: "Сбалансированно" },
                { value: "creative", label: "Креативно" },
              ]}
            />
            <p className="hint">
              {styleOf(s.temperature) === "strict" && "Близко к характеристикам, без лишних образов. Подходит для маркетплейсов и каталогов."}
              {styleOf(s.temperature) === "balanced" && "Живой язык и точные факты. Подходит для большинства задач."}
              {styleOf(s.temperature) === "creative" && "Больше ярких образов и неожиданных формулировок. Подходит для соцсетей и слоганов."}
            </p>
          </Section>

          <Section icon={<SlidersHorizontal className="size-5" />} title="По умолчанию" text="С этими параметрами открывается студия.">
            <div>
              <p className="label">Язык</p>
              <ChipGroup<Language> label="Язык" value={s.default_language} onChange={(v) => set("default_language", v)}
                options={(Object.keys(LANGUAGES) as Language[]).map((k) => ({ value: k, label: LANGUAGES[k] }))} />
            </div>
            <div>
              <p className="label">Тональность</p>
              <ChipGroup<Tone> label="Тональность" value={s.default_tone} onChange={(v) => set("default_tone", v)}
                options={(Object.keys(TONES) as Tone[]).map((k) => { const I = TONE_ICON[k]; return { value: k, label: TONES[k], icon: <I className="size-3.5" /> }; })} />
            </div>
            <div>
              <p className="label">Площадка</p>
              <ChipGroup<Platform> label="Площадка" value={s.default_platform} onChange={(v) => set("default_platform", v)}
                options={(Object.keys(PLATFORMS) as Platform[]).map((k) => { const I = PLATFORM_ICON[k]; return { value: k, label: PLATFORMS[k], icon: <I className="size-3.5" /> }; })} />
            </div>
            <div>
              <label className="label" htmlFor="d-len">Объём описания</label>
              <select id="d-len" className="input" value={s.description_length} onChange={(e) => set("description_length", e.target.value as AppSettings["description_length"])}>
                {Object.entries(DESCRIPTION_LENGTHS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </Section>

          <Section icon={<Mic2 className="size-5" />} title="Голос бренда" text="Учитывается в каждом тексте, который создаёт ContentAI.">
            <div>
              <label className="label" htmlFor="brand">Название магазина или бренда</label>
              <input id="brand" className="input" maxLength={100} value={s.brand_name} onChange={(e) => set("brand_name", e.target.value)} />
            </div>
            <div>
              <label className="label" htmlFor="voice">Описание стиля</label>
              <textarea id="voice" rows={3} maxLength={1000} className="input" value={s.brand_voice} onChange={(e) => set("brand_voice", e.target.value)} placeholder="Например: говорим просто и честно, без пафоса, с заботой о покупателе" />
            </div>
            <div>
              <label className="label" htmlFor="stop">Запрещённые слова</label>
              <input id="stop" className="input" maxLength={500} value={s.stop_words} onChange={(e) => set("stop_words", e.target.value)} placeholder="через запятую: лучший, уникальный, №1" />
              <p className="hint">Эти слова не появятся в текстах. Если всё же встретятся, вы увидите предупреждение.</p>
            </div>
          </Section>

          <div className="sticky bottom-4 z-10 flex justify-end">
            <Button type="submit" size="lg" loading={saving} icon={<Save className="size-4" />}>Сохранить настройки</Button>
          </div>
        </div>

        <aside className="space-y-5 xl:sticky xl:top-6">
          <section className="rounded-[var(--radius-xl2)] bg-ink p-5 text-white animate-rise">
            <h2 className="flex items-center gap-2 font-semibold"><Lightbulb className="size-4 text-[#ffd66b]" />Как получить лучшие тексты</h2>
            <ol className="mt-4 space-y-3 text-sm text-white/80">
              {[
                "Заполните характеристики товара подробно: размеры, материалы, гарантию. Тексты строятся только на этих фактах.",
                "Опишите аудиторию конкретно: «студенты и офисные работники» лучше, чем «все».",
                "Укажите голос бренда — и тексты будут звучать в одном стиле.",
                "Перед публикацией перечитайте текст и поправьте детали прямо в результате.",
              ].map((t, i) => (
                <li key={i} className="flex gap-3">
                  <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-semibold">{i + 1}</span>
                  <span className="leading-relaxed">{t}</span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </form>
    </>
  );
}
