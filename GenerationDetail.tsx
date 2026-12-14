// Карточка одной генерации из истории.
import { AlertTriangle, ArrowLeft, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { friendlyError } from "../errors";
import { api } from "../api";
import ResultView from "../components/ResultView";
import { Button, ErrorBox, PageHeader, Spinner } from "../components/ui";
import { formatDateTime } from "../labels";
import type { Generation } from "../types";

export default function GenerationDetail() {
  const { id } = useParams();
  const [g, setG] = useState<Generation | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.generations.get(Number(id)).then(setG).catch((e) => setError(e.message));
  }, [id]);

  return (
    <>
      <Link to="/history" className="mb-4 inline-flex items-center gap-1.5 rounded-lg text-sm text-mute transition hover:text-ink">
        <ArrowLeft className="size-4" /> К истории
      </Link>
      {error && <ErrorBox message={error} />}
      {!g && !error && <Spinner />}
      {g && (
        <>
          <PageHeader
            title={g.product_name}
            description={`Генерация №${g.id} · ${formatDateTime(g.created_at)}`}
            actions={
              <Link to={g.product_id ? `/generator?product=${g.product_id}` : "/generator"}>
                <Button variant="secondary" icon={<Sparkles className="size-4" />}>Сгенерировать заново</Button>
              </Link>
            }
          />
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
            <aside className="card overflow-hidden xl:sticky xl:top-6">
              <p className="bg-ink px-5 py-3 text-sm font-semibold text-white">Входные данные</p>
              <dl className="space-y-4 p-5 text-sm">
                <div><dt className="section-title">Характеристики</dt><dd className="mt-1 leading-relaxed text-ink">{g.features}</dd></div>
                <div><dt className="section-title">Аудитория</dt><dd className="mt-1 text-ink">{g.audience}</dd></div>
                {g.extra_notes && <div><dt className="section-title">Дополнительно</dt><dd className="mt-1 text-ink">{g.extra_notes}</dd></div>}
              </dl>
            </aside>
            {g.status === "success" ? (
              <ResultView generation={g} onChange={setG} />
            ) : (
              <section className="card p-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-rose text-rose-ink"><AlertTriangle className="size-5" /></span>
                  <h2 className="font-display text-lg font-semibold">Не удалось создать тексты</h2>
                </div>
                <div className="mt-4"><ErrorBox message={friendlyError(g.error_message)} /></div>
                <p className="mt-3 text-sm text-mute">Попробуйте создать материал ещё раз в студии с теми же данными.</p>
              </section>
            )}
          </div>
        </>
      )}
    </>
  );
}
