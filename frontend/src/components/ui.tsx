// Базовые UI-компоненты дизайн-системы ContentAI.
import { Loader2, X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";

/* ---------- Логотип ---------- */

export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#2459e8" />
      <path d="M20.6 10.6a7.4 7.4 0 1 0 0 10.8" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M23.6 12.2l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z" fill="#ffd66b" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-none">
        <p className="font-display text-[17px] font-semibold">
          Content<span className="text-brand-600">AI</span>
        </p>
        <p className="mt-1 text-[11px] text-mute">AI-студия контента</p>
      </div>
    </div>
  );
}

/* ---------- Пастельные тона ---------- */

export type Pastel = "lilac" | "peach" | "mint" | "butter" | "sky" | "rose";
export const PASTEL: Record<Pastel, { bg: string; ink: string; dot: string }> = {
  lilac: { bg: "bg-lilac", ink: "text-brand-700", dot: "bg-brand-500" },
  peach: { bg: "bg-peach", ink: "text-peach-ink", dot: "bg-peach-ink" },
  mint: { bg: "bg-mint", ink: "text-mint-ink", dot: "bg-mint-ink" },
  butter: { bg: "bg-butter", ink: "text-butter-ink", dot: "bg-butter-ink" },
  sky: { bg: "bg-sky", ink: "text-sky-ink", dot: "bg-sky-ink" },
  rose: { bg: "bg-rose", ink: "text-rose-ink", dot: "bg-rose-ink" },
};
const PASTEL_ORDER: Pastel[] = ["lilac", "peach", "mint", "sky", "butter", "rose"];

/** Стабильный пастельный цвет для строки (категории, товара). */
export function pastelFor(key: string): Pastel {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PASTEL_ORDER[h % PASTEL_ORDER.length];
}

/* ---------- Кнопки ---------- */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "soft" | "dark";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 shadow-[0_6px_18px_-8px_rgb(36_89_232/0.7)]",
  secondary: "bg-paper text-ink border border-line hover:border-brand-200 hover:bg-brand-50",
  ghost: "text-ink-soft hover:bg-milk-deep",
  danger: "bg-paper text-rose-ink border border-rose hover:bg-rose",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100",
  dark: "bg-ink text-white hover:bg-ink-soft",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({ variant = "primary", size = "md", loading, icon, children, className = "", disabled, ...rest }: ButtonProps) {
  const sizes = { sm: "h-8 px-3 text-[13px] gap-1.5 rounded-lg", md: "h-10 px-4 text-sm gap-2 rounded-xl", lg: "h-12 px-5 text-[15px] gap-2 rounded-xl" }[size];
  return (
    <button
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap transition duration-150 active:scale-[0.98] focus-visible:ring-4 focus-visible:ring-brand-200 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100 ${sizes} ${VARIANTS[variant]} ${className}`}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function IconButton({ label, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`inline-grid size-8 place-items-center rounded-lg text-mute transition hover:bg-milk-deep hover:text-ink focus-visible:ring-4 focus-visible:ring-brand-200 focus-visible:outline-none ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/* ---------- Карточки и заголовки ---------- */

export function Card({ title, icon, actions, children, className = "", padded = true, style }: {
  title?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
  style?: CSSProperties;
}) {
  return (
    <section className={`card min-w-0 ${className}`} style={style}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-1">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            {icon && <span className="text-brand-600">{icon}</span>}
            {title}
          </h2>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, description, actions, kicker }: { title: string; description?: string; actions?: ReactNode; kicker?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 animate-rise">
      <div className="max-w-2xl">
        {kicker && <div className="mb-2">{kicker}</div>}
        <h1 className="font-display text-[clamp(26px,3vw,36px)] leading-[1.08] font-semibold text-ink">{title}</h1>
        {description && <p className="mt-2 text-[15px] leading-relaxed text-mute">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- Бейджи ---------- */

type BadgeTone = "neutral" | "success" | "error" | "brand" | "warning" | Pastel;
const BADGE: Record<string, string> = {
  neutral: "bg-milk-deep text-ink-soft",
  success: "bg-mint text-mint-ink",
  error: "bg-rose text-rose-ink",
  brand: "bg-brand-50 text-brand-700",
  warning: "bg-butter text-butter-ink",
};

export function Badge({ tone = "neutral", children, className = "" }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  const cls = BADGE[tone] ?? `${PASTEL[tone as Pastel].bg} ${PASTEL[tone as Pastel].ink}`;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${cls} ${className}`}>{children}</span>;
}

/** Кольцевой индикатор оценки качества 0–100. */
export function QualityRing({ score, size = 40 }: { score: number | null; size?: number }) {
  if (score === null) return <span className="text-sm text-mute">—</span>;
  const r = 15.5;
  const c = 2 * Math.PI * r;
  const color = score >= 90 ? "#1d6a46" : score >= 70 ? "#a07200" : "#9a2b4c";
  return (
    <span className="relative inline-grid place-items-center" style={{ width: size, height: size }} title={`Автопроверки: ${score}%`}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" stroke="#ece6db" strokeWidth="3.5" />
        <circle cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <span className="tabular text-[11px] font-semibold" style={{ color }}>{score}</span>
    </span>
  );
}

export function QualityBadge({ score }: { score: number | null }) {
  if (score === null) return <span className="text-mute">—</span>;
  const tone: BadgeTone = score >= 90 ? "success" : score >= 70 ? "warning" : "error";
  return <Badge tone={tone}>{score}%</Badge>;
}

/* ---------- Состояния ---------- */

export function Spinner({ label = "Загрузка…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-mute">
      <Loader2 className="size-4 animate-spin text-brand-600" /> {label}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-milk-deep ${className}`} />;
}

export function EmptyState({ icon, title, text, action, tone = "lilac" }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode; tone?: Pastel }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className={`mb-4 grid size-14 place-items-center rounded-2xl ${PASTEL[tone].bg} ${PASTEL[tone].ink}`}>{icon}</div>}
      <p className="font-display text-base font-semibold text-ink">{title}</p>
      {text && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-mute">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-rose bg-rose/60 px-4 py-3 text-sm text-rose-ink animate-pop">
      <span>{message}</span>
      {onRetry && (
        <button className="shrink-0 font-semibold underline underline-offset-2" onClick={onRetry}>
          Повторить
        </button>
      )}
    </div>
  );
}

/* ---------- Модальные окна ---------- */

export function Modal({ open, title, onClose, children, footer, wide }: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-ink/35 p-4 pt-[8vh] backdrop-blur-[2px]" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-3xl border border-line bg-paper shadow-2xl animate-pop`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between px-6 pt-5 pb-2">
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <IconButton label="Закрыть" onClick={onClose}><X className="size-4" /></IconButton>
        </header>
        <div className="px-6 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 px-6 pt-2 pb-5">{footer}</footer>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, text, confirmLabel = "Удалить", onConfirm, onClose, loading }: {
  open: boolean;
  title: string;
  text: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onClose: () => void;
  loading?: boolean;
}) {
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Отмена</Button>
          <Button variant="danger" onClick={onConfirm} loading={loading}>{confirmLabel}</Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-mute">{text}</p>
    </Modal>
  );
}

/* ---------- Показатели ---------- */

export function StatCard({ label, value, hint, icon, tone, className = "", style }: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: Pastel;
  className?: string;
  style?: CSSProperties;
}) {
  const t = tone ? PASTEL[tone] : null;
  return (
    <div className={`rounded-[var(--radius-xl2)] p-5 animate-rise ${t ? `${t.bg}` : "card"} ${className}`} style={style}>
      <div className="flex items-start justify-between gap-3">
        <p className={`min-w-0 text-sm leading-snug font-medium [overflow-wrap:anywhere] ${t ? t.ink : "text-mute"}`}>{label}</p>
        {icon && <span className={`grid size-8 shrink-0 place-items-center rounded-xl ${t ? "bg-white/60" : "bg-brand-50"} ${t ? t.ink : "text-brand-600"}`}>{icon}</span>}
      </div>
      <p className="tabular mt-3 font-display text-[clamp(26px,2.6vw,34px)] leading-none font-semibold text-ink">{value}</p>
      {hint && <p className={`mt-2 text-xs ${t ? `${t.ink} opacity-80` : "text-mute"}`}>{hint}</p>}
    </div>
  );
}

export function SegmentedControl<T extends string | number>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-paper p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${o.value === value ? "bg-ink text-white" : "text-mute hover:bg-milk-deep hover:text-ink"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Набор «чипов» для выбора одного значения. */
export function ChipGroup<T extends string>({ value, options, onChange, label }: {
  value: T;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="chip" onClick={() => onChange(o.value)}>
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
