// Аналитика для пользователя: сколько материалов создано, что востребовано, сколько времени занимает.
// Все показатели сервер считает по фактическим записям истории.
// Технические показатели (токены, модели, ошибки, автопроверки) доступны через API /api/analytics/summary
// и описаны в docs/TESTING.md — в интерфейсе они не показываются.
import { BarChart3, Clock, Globe2, Package, PenLine, Sparkles, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { BarList, DailyGenerationsChart, LatencyChart } from "../components/charts";
import { Button, Card, EmptyState, ErrorBox, PageHeader, SegmentedControl, Skeleton, StatCard } from "../components/ui";
import { CONTENT_ICON, PLATFORM_ICON, TONE_ICON } from "../icons";
import { formatNumber, formatSeconds, labelFor } from "../labels";
import type { Analytics as AnalyticsData, ContentType, Platform, Tone } from "../types";

const PERIODS = [
  { value: 7, label: "7 дней" },
  { value: 30, label: "30 дней" },
  { value: 90, label: "90 дней" },
  { value: 0, label: "Всё время" },
];

const PERIOD_TEXT: Record<number, string> = { 7: "за 7 дней", 30: "за 30 дней", 90: "за 90 дней", 0: "за всё время" };

export default function Analytics() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    setError("");
    api.analytics(days).then(setData).catch((e) => setError(e.message));
  };
  useEffect(load, [days]);

  const created = data?.success_count ?? 0;

  return (
    <>
      <PageHeader
        title="Аналитика"
        description="Сколько материалов вы создаёте, какие тексты и площадки востребованы и сколько времени это занимает."
        actions={<SegmentedControl label="Период" value={days} options={PERIODS} onChange={setDays} />}
      />
      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-32" />)}</div>
      )}
      {data && created === 0 && (
        <div className="card">
          <EmptyState
            icon={<BarChart3 className="size-6" />}
            title="Пока нет материалов за этот период"
            text="Создайте первые тексты — статистика появится автоматически."
            action={<Link to="/generator"><Button icon={<Sparkles className="size-4" />}>Создать материал</Button></Link>}
          />
        </div>
      )}
      {data && created > 0 && (
        <div className="space-y-5">
          {/* Ключевые показатели */}
          <div className="grid gap-4 md:grid-cols-4 xl:grid-cols-6">
            <div className="rounded-[var(--radius-xl2)] bg-ink p-6 text-white md:col-span-2 xl:row-span-2 animate-rise">
              <div className="flex items-center justify-between">
                <p className="text-sm text-white/70">Создано материалов</p>
                <span className="grid size-8 place-items-center rounded-xl bg-white/10"><Sparkles className="size-4" /></span>
              </div>
              <p className="tabular mt-4 font-display text-[clamp(44px,5vw,64px)] leading-none font-semibold">{formatNumber(created)}</p>
              <p className="mt-3 text-sm text-white/70">{PERIOD_TEXT[days]}</p>
              <p className="mt-6 text-sm text-white/75">
                Товаров с материалами: <b className="tabular text-white">{data.top_products.length}</b> из {formatNumber(data.products_total)}
              </p>
            </div>
            <StatCard className="xl:col-span-2" tone="lilac" label="Среднее время создания" value={formatSeconds(data.avg_latency_ms)} hint="От нажатия кнопки до готовых текстов" icon={<Clock className="size-4" />} />
            <StatCard className="xl:col-span-2" tone="mint" label="Ваша оценка" value={data.avg_rating === null ? "—" : `${formatNumber(data.avg_rating, 1)} из 5`} hint={data.rated_count ? `Оценено: ${data.rated_count}` : "Оцените материалы звёздами"} icon={<Star className="size-4" />} />
            <StatCard className="xl:col-span-2" label="Доработано вручную" value={data.edit_rate === null ? "—" : `${formatNumber(data.edit_rate, 0)}%`} hint={`Отредактировано: ${data.edited_count}`} icon={<PenLine className="size-4" />} />
            <StatCard className="xl:col-span-2" label="Товаров в каталоге" value={formatNumber(data.products_total)} icon={<Package className="size-4" />} />
          </div>

          <div className="grid gap-5 xl:grid-cols-12">
            <Card title="Активность по дням" className="xl:col-span-7"><DailyGenerationsChart data={data.by_day} createdOnly /></Card>
            <Card title="Время создания по дням, с" className="xl:col-span-5"><LatencyChart data={data.by_day} /></Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-12">
            <Card title="Популярные виды контента" className="xl:col-span-7">
              <BarList
                data={data.by_content_type.map((c) => {
                  const I = CONTENT_ICON[c.key as ContentType];
                  return { label: labelFor("content", c.key), value: c.count, icon: I ? <I className="size-4 text-mute" /> : undefined };
                })}
              />
            </Card>
            <Card title="Площадки" className="xl:col-span-5">
              <BarList
                data={data.by_platform.filter((r) => r.success > 0).map((r) => {
                  const I = PLATFORM_ICON[r.key as Platform];
                  return { label: labelFor("platform", r.key), value: r.success, icon: I ? <I className="size-4 text-mute" /> : undefined };
                })}
              />
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-12">
            <Card title="Тональность" className="xl:col-span-4">
              <BarList
                data={data.by_tone.filter((r) => r.success > 0).map((r) => {
                  const I = TONE_ICON[r.key as Tone];
                  return { label: labelFor("tone", r.key), value: r.success, icon: I ? <I className="size-4 text-mute" /> : undefined };
                })}
              />
            </Card>
            <Card title="Языки" icon={<Globe2 className="size-4" />} className="xl:col-span-3">
              <BarList data={data.by_language.filter((r) => r.success > 0).map((r) => ({ label: labelFor("language", r.key), value: r.success }))} />
            </Card>
            <Card title="Товары-лидеры" icon={<Package className="size-4" />} className="xl:col-span-5">
              <ol className="space-y-2 text-sm">
                {data.top_products.map((p, i) => (
                  <li key={p.name} className="flex items-center gap-3">
                    <span className="tabular grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{i + 1}</span>
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="tabular font-semibold">{p.count}</span>
                  </li>
                ))}
              </ol>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
