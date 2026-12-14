// Главная: приветствие с быстрым запуском, инструменты, статистика, последние материалы.
import { ArrowRight, ArrowUpRight, Clock, Package, PenLine, Sparkles, Star, Zap } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { DailyGenerationsChart } from "../components/charts";
import { Badge, Button, Card, EmptyState, ErrorBox, PASTEL, QualityRing, Skeleton, StatCard } from "../components/ui";
import { CONTENT_HINT, CONTENT_ICON, CONTENT_TONE, PLATFORM_ICON } from "../icons";
import { ALL_CONTENT_TYPES, CONTENT_TYPES, PLATFORMS, formatDateTime, formatNumber, formatSeconds } from "../labels";
import type { Analytics, ContentType, Generation, Product } from "../types";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return "Доброй ночи";
  if (h < 12) return "Доброе утро";
  if (h < 18) return "Добрый день";
  return "Добрый вечер";
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Analytics | null>(null);
  const [recent, setRecent] = useState<Generation[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [error, setError] = useState("");
  const [pick, setPick] = useState("");
  const [types, setTypes] = useState<ContentType[]>(["title", "description", "posts"]);

  const load = () => {
    setError("");
    Promise.all([api.analytics(14), api.generations.list({ limit: 6, status: "success" }), api.products.list()])
      .then(([a, list, prods]) => {
        setStats(a);
        setRecent(list.items);
        setProducts(prods);
        if (prods[0]) setPick((p) => p || String(prods[0].id));
      })
      .catch((e) => setError(e.message));
  };
  useEffect(load, []);

  const quickStart = (e: FormEvent) => {
    e.preventDefault();
    const q = new URLSearchParams();
    if (pick) q.set("product", pick);
    if (types.length) q.set("types", types.join(","));
    navigate(`/generator?${q}`);
  };

  const toggle = (t: ContentType) => setTypes((list) => (list.includes(t) ? list.filter((x) => x !== t) : [...list, t]));
  const latest = recent[0];

  return (
    <div className="space-y-5">
      {error && <ErrorBox message={error} onRetry={load} />}

      {/* Ряд 1: приветствие + ключевые цифры */}
      <div className="grid gap-5 xl:grid-cols-12">
        <section className="relative overflow-hidden rounded-[28px] bg-brand-600 p-6 text-white sm:p-8 xl:col-span-8 animate-rise">
          <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,250px)]">
            <div>
              <p className="text-sm text-white/75">{greeting()}!</p>
              <h1 className="mt-2 font-display text-[clamp(28px,3vw,42px)] leading-[1.05] font-semibold">
                Что создадим сегодня?
              </h1>
              <p className="mt-3 max-w-md text-[15px] leading-relaxed text-white/80">
                Выберите товар и нужные тексты — ContentAI напишет их под вашу аудиторию и площадку за несколько секунд.
              </p>

            </div>

            {/* Последний результат — реальные данные из истории */}
            <div className="hidden lg:block">
              {latest?.result ? (
                <Link to={`/history/${latest.id}`} className="group block rotate-[1.5deg] rounded-2xl bg-paper p-4 text-ink shadow-2xl transition hover:rotate-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-mute">Последний результат</span>
                    <QualityRing score={latest.quality_score} size={32} />
                  </div>
                  <p className="mt-2 line-clamp-3 font-display text-[15px] leading-snug font-semibold">
                    {latest.result.title ?? latest.result.slogans?.[0] ?? latest.result.posts?.[0] ?? latest.product_name}
                  </p>
                  {latest.result.posts?.[0] && <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-mute">{latest.result.posts[0]}</p>}
                  <div className="mt-3 flex flex-wrap gap-1">
                    {(latest.result.hashtags ?? []).slice(0, 3).map((h) => (
                      <span key={h} className="rounded-full bg-mint px-2 py-0.5 text-[11px] text-mint-ink">#{h}</span>
                    ))}
                  </div>
                  <span className="mt-3 flex items-center gap-1 text-xs font-medium text-brand-700">Открыть <ArrowUpRight className="size-3.5 transition group-hover:translate-x-0.5" /></span>
                </Link>
              ) : (
                <div className="rounded-2xl border border-white/25 p-5 text-sm text-white/80">
                  Здесь появится последний созданный материал.
                </div>
              )}
            </div>
          </div>
              <form onSubmit={quickStart} className="relative mt-6 space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row">
                  <label htmlFor="quick-product" className="sr-only">Товар</label>
                  <select
                    id="quick-product"
                    value={pick}
                    onChange={(e) => setPick(e.target.value)}
                    className="h-12 min-w-0 flex-1 rounded-xl border-0 bg-white px-4 text-[15px] text-ink focus:ring-4 focus:ring-white/40 focus:outline-none"
                  >
                    <option value="">Ввести данные вручную</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                  <Button type="submit" size="lg" variant="dark" icon={<Sparkles className="size-4" />}>Открыть в студии</Button>
                </div>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Что сгенерировать">
                  {ALL_CONTENT_TYPES.map((t) => {
                    const Icon = CONTENT_ICON[t];
                    const on = types.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggle(t)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition ${on ? "bg-white text-brand-700" : "bg-white/12 text-white/85 hover:bg-white/20"}`}
                      >
                        <Icon className="size-3.5" />
                        {CONTENT_TYPES[t]}
                      </button>
                    );
                  })}
                </div>
              </form>
        </section>

        <div className="grid gap-5 sm:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          {stats ? (
            <>
              <StatCard
                tone="lilac"
                label="Создано материалов"
                value={formatNumber(stats.success_count)}
                hint="За последние 14 дней"
                icon={<Zap className="size-4" />}
                style={{ animationDelay: "60ms" }}
              />
              <StatCard
                tone="mint"
                label="Среднее время создания"
                value={formatSeconds(stats.avg_latency_ms)}
                hint="От нажатия кнопки до готовых текстов"
                icon={<Clock className="size-4" />}
                style={{ animationDelay: "120ms" }}
              />
              <StatCard
                tone="butter"
                label="Товаров в каталоге"
                value={formatNumber(stats.products_total)}
                hint="Готовы к созданию текстов"
                icon={<Package className="size-4" />}
                className="sm:col-span-2 xl:col-span-1"
                style={{ animationDelay: "180ms" }}
              />
            </>
          ) : (
            <>
              <Skeleton className="h-36" />
              <Skeleton className="h-36" />
              <Skeleton className="h-36" />
            </>
          )}
        </div>
      </div>

      {/* Ряд 2: инструменты */}
      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-display text-lg font-semibold">Инструменты</h2>
          <Link to="/generator" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">Вся студия <ArrowRight className="size-3.5" /></Link>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6 xl:grid-cols-12">
          {ALL_CONTENT_TYPES.map((t, i) => {
            const Icon = CONTENT_ICON[t];
            const tone = PASTEL[CONTENT_TONE[t]];
            const span = i < 2 ? "md:col-span-3 xl:col-span-3" : "md:col-span-2 xl:col-span-2";
            return (
              <Link
                key={t}
                to={`/generator?types=${t}`}
                className={`group flex flex-col justify-between rounded-[22px] p-4 transition duration-200 hover:-translate-y-1 ${tone.bg} ${span} ${i === 0 ? "col-span-2" : ""} animate-rise`}
                style={{ animationDelay: `${80 + i * 40}ms`, minHeight: i < 2 ? 150 : 130 }}
              >
                <div className="flex items-start justify-between">
                  <span className={`grid size-10 place-items-center rounded-xl bg-white/70 ${tone.ink}`}><Icon className="size-5" /></span>
                  <ArrowUpRight className={`size-4 ${tone.ink} opacity-0 transition group-hover:opacity-100`} />
                </div>
                <div className="mt-4">
                  <p className="font-semibold text-ink">{CONTENT_TYPES[t]}</p>
                  <p className={`mt-0.5 text-xs leading-snug ${tone.ink}`}>{CONTENT_HINT[t]}</p>
                </div>
              </Link>
            );
          })}
          <Link
            to="/products"
            className="group col-span-2 flex flex-col justify-between rounded-[22px] border border-dashed border-line bg-paper p-4 transition hover:border-brand-400 md:col-span-6 xl:col-span-12 xl:flex-row xl:items-center"
          >
            <span className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-milk-deep text-ink-soft"><Package className="size-5" /></span>
              <span>
                <span className="block font-semibold">Каталог товаров</span>
                <span className="text-xs text-mute">{stats ? `${formatNumber(stats.products_total)} товаров · импорт CSV` : "Товары и импорт CSV"}</span>
              </span>
            </span>
            <span className="mt-3 flex items-center gap-1 text-sm font-medium text-brand-700 xl:mt-0">Открыть каталог <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" /></span>
          </Link>
        </div>
      </section>

      {/* Ряд 3: активность + показатели */}
      <div className="grid gap-5 xl:grid-cols-12">
        <Card title="Активность за 14 дней" className="xl:col-span-8">
          {!stats ? (
            <Skeleton className="h-60" />
          ) : stats.generations_total === 0 ? (
            <EmptyState title="Пока нет материалов" text="График заполнится, когда вы создадите первые тексты." />
          ) : (
            <DailyGenerationsChart data={stats.by_day} createdOnly />
          )}
        </Card>
        <div className="grid gap-5 sm:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
          {stats && (
            <>
              <StatCard
                label="Доработано вручную"
                value={stats.edit_rate === null ? "—" : `${formatNumber(stats.edit_rate, 0)}%`}
                hint="Доля материалов, которые вы отредактировали"
                icon={<PenLine className="size-4" />}
              />
              <StatCard
                label="Ваша оценка текстов"
                value={stats.avg_rating === null ? "—" : `${formatNumber(stats.avg_rating, 1)} из 5`}
                hint={stats.rated_count ? `Оценено материалов: ${stats.rated_count}` : "Оцените материалы звёздами"}
                icon={<Star className="size-4" />}
              />
            </>
          )}
        </div>
      </div>

      {/* Ряд 4: последние материалы */}
      <section>
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-display text-lg font-semibold">Последние материалы</h2>
          <Link to="/history" className="flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">Вся история <ArrowRight className="size-3.5" /></Link>
        </div>
        {recent.length === 0 ? (
          <div className="card">
            <EmptyState
              icon={<Sparkles className="size-6" />}
              title="Материалов пока нет"
              text="Создайте первый контент — он появится здесь."
              action={<Link to="/generator"><Button>Перейти в студию</Button></Link>}
            />
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {recent.map((g, i) => {
              const PIcon = PLATFORM_ICON[g.platform];
              return (
                <Link key={g.id} to={`/history/${g.id}`} className="card card-hover flex flex-col p-4 animate-rise" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="brand"><PIcon className="size-3" />{PLATFORMS[g.platform]}</Badge>
                    <QualityRing score={g.quality_score} size={30} />
                  </div>
                  <p className="mt-3 line-clamp-2 font-semibold leading-snug">
                    {g.result?.title ?? g.result?.posts?.[0] ?? g.result?.description ?? g.product_name}
                  </p>
                  <p className="mt-auto pt-3 text-xs text-mute">{g.product_name} · {formatDateTime(g.created_at)}</p>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
