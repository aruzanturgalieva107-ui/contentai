// Каталог товаров: карточки или таблица, поиск, категории, добавление, правка, удаление, импорт CSV.
import { History, Package, Pencil, Plus, Search, Sparkles, Trash2, Upload, Users } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useToast } from "../components/Toast";
import { Badge, Button, ConfirmDialog, EmptyState, ErrorBox, IconButton, Modal, PageHeader, SegmentedControl, Skeleton, pastelFor } from "../components/ui";
import { formatPrice } from "../labels";
import type { Product, ProductInput } from "../types";

const BLANK: ProductInput = { name: "", category: "", features: "", audience: "", price: null };
type View = "grid" | "table";

function loadView(): View {
  try {
    return localStorage.getItem("cai_products_view") === "table" ? "table" : "grid";
  } catch {
    return "grid";
  }
}

export default function Products() {
  const toast = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<Product[] | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [view, setView] = useState<View>(loadView);
  const [editing, setEditing] = useState<Product | "new" | null>(null);
  const [toDelete, setToDelete] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    setError("");
    api.products.list(search, category).then(setItems).catch((e) => setError(e.message));
  }, [search, category]);

  useEffect(() => {
    const t = setTimeout(load, 250); // задержка, чтобы не отправлять запрос на каждую букву
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (!search && !category && items) setAllCategories([...new Set(items.map((p) => p.category).filter(Boolean))].sort());
  }, [items, search, category]);

  const changeView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem("cai_products_view", v);
    } catch {
      /* хранилище недоступно — просто не запоминаем */
    }
  };

  const onImport = async (file: File) => {
    try {
      const r = await api.products.importCsv(file);
      const details = r.errors.slice(0, 3).map((e) => `строка ${e.row}: ${e.message}`).join("; ");
      toast(
        `Импортировано товаров: ${r.created}${r.errors.length ? `. Пропущено строк: ${r.errors.length} (${details}${r.errors.length > 3 ? "; …" : ""})` : ""}`,
        r.errors.length ? "error" : "success",
      );
      load();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api.products.remove(toDelete.id);
      toast("Товар удалён");
      setToDelete(null);
      load();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const filtered = Boolean(search || category);

  return (
    <>
      <PageHeader
        title="Каталог товаров"
        description="Ваши товары и их характеристики. Тексты пишутся только на основе того, что указано в карточке."
        actions={
          <>
            <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])} />
            <Button variant="secondary" icon={<Upload className="size-4" />} onClick={() => fileRef.current?.click()} title="Колонки: name; category; features; audience; price">
              Импорт CSV
            </Button>
            <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Добавить товар</Button>
          </>
        }
      />

      {/* Панель фильтров */}
      <div className="mb-5 flex flex-wrap items-center gap-3 animate-rise">
        <div className="relative min-w-[240px] flex-1">
          <Search className="pointer-events-none absolute top-3 left-3.5 size-4 text-mute" />
          <input className="input pl-10" placeholder="Поиск по названию и характеристикам" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Поиск" />
        </div>
        <SegmentedControl<View> label="Вид" value={view} onChange={changeView} options={[{ value: "grid", label: "Карточки" }, { value: "table", label: "Таблица" }]} />
      </div>
      {allCategories.length > 0 && (
        <div className="mb-5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Категория">
          <button className="chip" role="radio" aria-checked={category === ""} onClick={() => setCategory("")}>Все категории</button>
          {allCategories.map((c) => (
            <button key={c} className="chip" role="radio" aria-checked={category === c} onClick={() => setCategory(c)}>{c}</button>
          ))}
        </div>
      )}

      {error && <ErrorBox message={error} onRetry={load} />}
      {!items && !error && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-56" />)}
        </div>
      )}
      {items && items.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Package className="size-6" />}
            title={filtered ? "Ничего не найдено" : "Каталог пуст"}
            text={filtered ? "Измените условия поиска." : "Добавьте товар вручную или импортируйте CSV-файл."}
            action={!filtered && <Button icon={<Plus className="size-4" />} onClick={() => setEditing("new")}>Добавить товар</Button>}
          />
        </div>
      )}

      {items && items.length > 0 && view === "grid" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((p, i) => {
            const tone = pastelFor(p.category || "—");
            return (
              <article key={p.id} className="card card-hover group flex flex-col p-5 animate-rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
                <div className="flex items-start justify-between gap-2">
                  {p.category ? <Badge tone={tone}>{p.category}</Badge> : <Badge>Без категории</Badge>}
                  <div className="flex gap-0.5 opacity-60 transition group-hover:opacity-100">
                    <IconButton label="Редактировать" onClick={() => setEditing(p)}><Pencil className="size-4" /></IconButton>
                    <IconButton label="Удалить" onClick={() => setToDelete(p)} className="hover:text-rose-ink"><Trash2 className="size-4" /></IconButton>
                  </div>
                </div>
                <h3 className="mt-3 font-display text-[17px] leading-snug font-semibold">{p.name}</h3>
                <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-mute">{p.features}</p>
                {p.audience && (
                  <p className="mt-3 flex items-start gap-1.5 text-xs text-ink-soft">
                    <Users className="mt-0.5 size-3.5 shrink-0 text-mute" />
                    {p.audience}
                  </p>
                )}
                <div className="mt-auto flex items-center justify-between gap-2 pt-5">
                  <div>
                    <p className="tabular font-display text-lg font-semibold">{formatPrice(p.price)}</p>
                    {p.generations_count > 0 ? (
                      <Link to={`/history?product=${p.id}`} className="flex items-center gap-1 text-xs text-brand-700 hover:underline">
                        <History className="size-3" /> генераций: {p.generations_count}
                      </Link>
                    ) : (
                      <p className="text-xs text-mute">ещё без генераций</p>
                    )}
                  </div>
                  <Button size="sm" icon={<Sparkles className="size-3.5" />} onClick={() => navigate(`/generator?product=${p.id}`)}>Создать контент</Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {items && items.length > 0 && view === "table" && (
        <div className="card overflow-x-auto animate-rise">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-mute">
                <th className="px-5 py-3 font-medium">Товар</th>
                <th className="px-4 py-3 font-medium">Категория</th>
                <th className="px-4 py-3 font-medium">Аудитория</th>
                <th className="px-4 py-3 text-right font-medium">Цена</th>
                <th className="px-4 py-3 text-right font-medium">Генераций</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((p) => (
                <tr key={p.id} className="align-top transition hover:bg-milk/70">
                  <td className="min-w-[240px] max-w-md px-5 py-3.5">
                    <p className="font-semibold">{p.name}</p>
                    <p className="mt-0.5 line-clamp-2 text-mute">{p.features}</p>
                  </td>
                  <td className="px-4 py-3.5">{p.category ? <Badge tone={pastelFor(p.category)}>{p.category}</Badge> : <span className="text-mute">—</span>}</td>
                  <td className="min-w-[160px] px-4 py-3.5 text-ink-soft">{p.audience || "—"}</td>
                  <td className="tabular px-4 py-3.5 text-right whitespace-nowrap">{formatPrice(p.price)}</td>
                  <td className="tabular px-4 py-3.5 text-right">
                    {p.generations_count > 0 ? <Link className="text-brand-700 hover:underline" to={`/history?product=${p.id}`}>{p.generations_count}</Link> : <span className="text-mute">0</span>}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex justify-end gap-0.5">
                      <IconButton label="Создать контент" onClick={() => navigate(`/generator?product=${p.id}`)} className="text-brand-600"><Sparkles className="size-4" /></IconButton>
                      <IconButton label="Редактировать" onClick={() => setEditing(p)}><Pencil className="size-4" /></IconButton>
                      <IconButton label="Удалить" onClick={() => setToDelete(p)} className="hover:text-rose-ink"><Trash2 className="size-4" /></IconButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ProductForm
          product={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Удалить товар?"
        text={`«${toDelete?.name}» будет удалён из каталога. История генераций по нему сохранится.`}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
        loading={deleting}
      />
    </>
  );
}

function ProductForm({ product, onClose, onSaved }: { product: Product | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<ProductInput>(product ? { name: product.name, category: product.category, features: product.features, audience: product.audience, price: product.price } : BLANK);
  const [priceText, setPriceText] = useState(product?.price != null ? String(product.price) : "");
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 2) e.name = "Минимум 2 символа";
    if (form.features.trim().length < 10) e.features = "Минимум 10 символов";
    const n = Number(priceText.replace(",", "."));
    if (priceText && (isNaN(n) || n < 0)) e.price = "Введите неотрицательное число";
    return e;
  }, [form, priceText]);

  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    const data = { ...form, price: priceText ? Number(priceText.replace(",", ".")) : null };
    try {
      if (product) await api.products.update(product.id, data);
      else await api.products.create(data);
      toast(product ? "Товар обновлён" : "Товар добавлен");
      onSaved();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const err = (k: string) => touched && errors[k] && <p className="mt-1.5 text-xs font-medium text-rose-ink">{errors[k]}</p>;

  return (
    <Modal
      open
      title={product ? "Редактирование товара" : "Новый товар"}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Отмена</Button>
          <Button type="submit" form="product-form" loading={saving}>Сохранить</Button>
        </>
      }
    >
      <form id="product-form" onSubmit={submit} noValidate className="space-y-4">
        <div>
          <label className="label" htmlFor="p-name">Название *</label>
          <input id="p-name" className={`input ${touched && errors.name ? "input-error" : ""}`} value={form.name} maxLength={150} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
          {err("name")}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="p-cat">Категория</label>
            <input id="p-cat" className="input" value={form.category} maxLength={80} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          </div>
          <div>
            <label className="label" htmlFor="p-price">Цена, ₸</label>
            <input id="p-price" inputMode="decimal" className={`input ${touched && errors.price ? "input-error" : ""}`} value={priceText} onChange={(e) => setPriceText(e.target.value)} />
            {err("price")}
          </div>
        </div>
        <div>
          <label className="label" htmlFor="p-feat">Характеристики и преимущества *</label>
          <textarea id="p-feat" rows={4} maxLength={2000} className={`input ${touched && errors.features ? "input-error" : ""}`} value={form.features} onChange={(e) => setForm({ ...form, features: e.target.value })} />
          {err("features")}
        </div>
        <div>
          <label className="label" htmlFor="p-aud">Целевая аудитория</label>
          <input id="p-aud" className="input" value={form.audience} maxLength={300} onChange={(e) => setForm({ ...form, audience: e.target.value })} />
        </div>
      </form>
    </Modal>
  );
}
