// История генераций: лента по дням, фильтры-чипы, постраничный вывод, экспорт CSV, удаление.
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, Download, History as HistoryIcon, PenLine, Search, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { friendlyError } from "../errors";
import { api } from "../api";
import { useToast } from "../components/Toast";
import { Badge, Button, ConfirmDialog, EmptyState, ErrorBox, IconButton, PageHeader, QualityRing, Skeleton } from "../components/ui";
import { CONTENT_ICON, PLATFORM_ICON } from "../icons";
import { CONTENT_TYPES, LANGUAGES, PLATFORMS, TONES, formatSeconds } from "../labels";
import type { Generation, GenerationList, Platform } from "../types";

const PAGE = 15;

function dayTitle(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (same(d, today)) return "Сегодня";
  if (same(d, yesterday)) return "Вчера";
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

const time = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

export default function History() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const productId = params.get("product") ? Number(params.get("product")) : null;
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<GenerationList | null>(null);
  const [error, setError] = useState("");
  const [toDelete, setToDelete] = useState<Generation | null>(null);

  const load = useCallback(() => {
    setError("");
    api.generations
      .list({ search, platform, status, product_id: productId, limit: PAGE, offset: page * PAGE })
      .then(setData)
      .catch((e) => setError(e.message));
  }, [search, platform, status, productId, page]);

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => setPage(0), [search, platform, status, productId]);

  const remove = async () => {
    if (!toDelete) return;
    try {
      await api.generations.remove(toDelete.id);
      toast("Запись удалена");
      setToDelete(null);
      load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const groups = useMemo(() => {
    const out: { title: string; items: Generation[] }[] = [];
    for (const g of data?.items ?? []) {
      const title = dayTitle(g.created_at);
      if (out.at(-1)?.title === title) out.at(-1)!.items.push(g);
      else out.push({ title, items: [g] });
    }
    return out;
  }, [data]);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;

  return (
    <>
      <PageHeader
        title="История"
        description="Все созданные материалы. Откройте запись, чтобы отредактировать, оценить или скачать тексты."
        actions={
          <a href={api.generations.historyCsvUrl({ search, platform, status })} download>
            <Button variant="secondary" icon={<Download className="size-4" />}>Экспорт CSV</Button>
          </a>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        {/* Фильтры */}
        <aside className="space-y-5 lg:sticky lg:top-6 animate-rise">
          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3.5 size-4 text-mute" />
            <input className="input pl-10" placeholder="Товар или текст" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Поиск" />
          </div>
          <div>
            <p className="section-title mb-2">Статус</p>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Статус">
              {[["", "Все"], ["success", "Успешные"], ["error", "С ошибкой"]].map(([v, l]) => (
                <button key={v} className="chip" role="radio" aria-checked={status === v} onClick={() => setStatus(v)}>{l}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="section-title mb-2">Площадка</p>
            <div className="flex flex-wrap gap-1.5 lg:flex-col lg:items-start" role="radiogroup" aria-label="Площадка">
              <button className="chip" role="radio" aria-checked={platform === ""} onClick={() => setPlatform("")}>Все площадки</button>
              {(Object.keys(PLATFORMS) as Platform[]).map((k) => {
                const I = PLATFORM_ICON[k];
                return (
                  <button key={k} className="chip" role="radio" aria-checked={platform === k} onClick={() => setPlatform(k)}>
                    <I className="size-3.5" />{PLATFORMS[k]}
                  </button>
                );
              })}
            </div>
          </div>
          {productId && (
            <button onClick={() => setParams({})} className="flex w-full items-center justify-between rounded-xl bg-brand-50 px-3 py-2 text-left text-sm text-brand-700 hover:bg-brand-100">
              Только выбранный товар
              <X className="size-4" />
            </button>
          )}
          {data && <p className="tabular text-sm text-mute">Найдено записей: <b className="text-ink">{data.total}</b></p>}
        </aside>

        {/* Лента */}
        <div className="min-w-0">
          {error && <ErrorBox message={error} onRetry={load} />}
          {!data && !error && <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}</div>}
          {data && data.items.length === 0 && (
            <div className="card">
              <EmptyState
                icon={<HistoryIcon className="size-6" />}
                title="Записей нет"
                text="Здесь появятся результаты после первой генерации или при других условиях фильтра."
                action={<Link to="/generator"><Button>Открыть студию</Button></Link>}
              />
            </div>
          )}
          {groups.map((grp) => (
            <section key={grp.title} className="mb-6">
              <h2 className="mb-2.5 flex items-center gap-3 text-sm font-semibold text-ink-soft">
                {grp.title}
                <span className="h-px flex-1 bg-line" />
              </h2>
              <ul className="space-y-2.5">
                {grp.items.map((g, i) => {
                  const PIcon = PLATFORM_ICON[g.platform];
                  const ok = g.status === "success";
                  return (
                    <li key={g.id} className="animate-rise" style={{ animationDelay: `${i * 30}ms` }}>
                      <Link
                        to={`/history/${g.id}`}
                        className={`group card card-hover flex items-center gap-4 p-4 ${ok ? "" : "border-rose/80 bg-rose/20"}`}
                      >
                        <div className="hidden w-12 shrink-0 text-center sm:block">
                          <p className="tabular text-sm font-semibold">{time(g.created_at)}</p>
                          <p className="tabular text-[11px] text-mute">№{g.id}</p>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">{g.product_name}</span>
                            {g.is_edited && <Badge tone="warning"><PenLine className="size-3" />изменено</Badge>}
                          </div>
                          <p className={`mt-1 line-clamp-1 text-sm ${ok ? "text-mute" : "text-rose-ink"}`}>
                            {ok ? g.result?.title ?? g.result?.posts?.[0] ?? g.result?.description ?? "—" : (
                              <><AlertTriangle className="mr-1 inline size-3.5" />{friendlyError(g.error_message)}</>
                            )}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-mute">
                            <Badge tone="brand"><PIcon className="size-3" />{PLATFORMS[g.platform]}</Badge>
                            <span>{TONES[g.tone]} · {LANGUAGES[g.language]}</span>
                            <span className="hidden items-center gap-1 md:flex">
                              {g.content_types.map((t) => {
                                const I = CONTENT_ICON[t];
                                return <I key={t} className="size-3.5" aria-label={CONTENT_TYPES[t]} />;
                              })}
                            </span>
                            <span className="tabular flex items-center gap-1"><Clock className="size-3" />{formatSeconds(g.latency_ms)}</span>
                          </div>
                        </div>
                        {ok ? <QualityRing score={g.quality_score} /> : <Badge tone="error">Ошибка</Badge>}
                        <IconButton
                          label="Удалить"
                          className="opacity-50 group-hover:opacity-100 hover:text-rose-ink"
                          onClick={(e) => {
                            e.preventDefault();
                            setToDelete(g);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </IconButton>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {data && data.total > PAGE && (
            <div className="flex items-center justify-center gap-3 text-sm text-mute">
              <Button size="sm" variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Назад" icon={<ChevronLeft className="size-4" />} />
              <span className="tabular">Страница {page + 1} из {pages}</span>
              <Button size="sm" variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)} aria-label="Вперёд" icon={<ChevronRight className="size-4" />} />
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Удалить запись?"
        text={`Генерация №${toDelete?.id} будет удалена без возможности восстановления и перестанет учитываться в аналитике.`}
        onConfirm={remove}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
