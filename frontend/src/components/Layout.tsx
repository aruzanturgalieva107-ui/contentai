// Каркас приложения: боковая навигация, мобильное меню, область страниц.
import { BarChart3, History, LayoutDashboard, Menu, Package, Plus, Settings, Sparkles, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { Logo } from "./ui";

const GROUPS = [
  {
    title: "Работа",
    items: [
      { to: "/", label: "Главная", icon: LayoutDashboard, end: true },
      { to: "/generator", label: "Студия генерации", icon: Sparkles },
      { to: "/products", label: "Каталог товаров", icon: Package },
      { to: "/history", label: "История", icon: History },
    ],
  },
  {
    title: "Отчёты и настройки",
    items: [
      { to: "/analytics", label: "Аналитика", icon: BarChart3 },
      { to: "/settings", label: "Настройки", icon: Settings },
    ],
  },
];

interface Health {
  api_key_configured: boolean;
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [health, setHealth] = useState<Health | null | undefined>(undefined);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    fetch("/api/health")
      .then((r) => r.json())
      .then((d: Health) => setHealth(d))
      .catch(() => setHealth(null));
  }, [location.pathname]);

  const status =
    health === undefined
      ? { dot: "bg-line", text: "Проверяем связь…" }
      : health === null
        ? { dot: "bg-rose-ink", text: "Нет связи с сервером" }
        : health.api_key_configured
          ? { dot: "bg-mint-ink", text: "Все сервисы работают" }
          : { dot: "bg-butter-ink", text: "Создание текстов временно недоступно" };

  const sidebar = (
    <nav className="flex h-full flex-col px-4 py-5" aria-label="Главное меню">
      <Link to="/" className="rounded-xl px-1.5 focus-visible:ring-4 focus-visible:ring-brand-200 focus-visible:outline-none">
        <Logo />
      </Link>

      <Link
        to="/generator"
        className="group mt-6 flex items-center justify-between rounded-2xl bg-ink px-4 py-3 text-sm font-medium text-white transition hover:bg-brand-700"
      >
        Новая генерация
        <span className="grid size-6 place-items-center rounded-lg bg-white/15 transition group-hover:rotate-90">
          <Plus className="size-4" />
        </span>
      </Link>

      <div className="mt-6 flex flex-col gap-5">
        {GROUPS.map((g) => (
          <div key={g.title}>
            <p className="mb-1.5 px-3 text-xs font-medium text-mute">{g.title}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                        isActive ? "bg-paper font-semibold text-ink shadow-[var(--shadow-soft)]" : "text-ink-soft hover:bg-milk-deep"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span className={`grid size-7 place-items-center rounded-lg transition ${isActive ? "bg-brand-600 text-white" : "bg-milk-deep text-mute group-hover:text-ink"}`}>
                          <Icon className="size-4" />
                        </span>
                        {label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-auto space-y-3 pt-6">
        <div className="flex items-center gap-2.5 rounded-xl bg-paper px-3 py-2.5 text-xs text-ink-soft ring-1 ring-line" role="status">
          <span className={`size-2 shrink-0 rounded-full ${status.dot}`} aria-hidden="true" />
          {status.text}
        </div>
        <p className="px-3 text-[11px] text-mute">© 2026 ContentAI</p>
      </div>
    </nav>
  );

  return (
    <div className="flex h-full">
      <aside className="hidden w-[264px] shrink-0 border-r border-line bg-milk lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <div className="absolute inset-0 bg-ink/35" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-[280px] bg-milk shadow-2xl animate-rise">
            <button className="absolute top-5 right-3 rounded-lg p-1.5 text-mute hover:bg-milk-deep" onClick={() => setOpen(false)} aria-label="Закрыть меню">
              <X className="size-5" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-milk/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-ink-soft hover:bg-milk-deep" aria-label="Открыть меню">
            <Menu className="size-5" />
          </button>
          <Logo />
          <Link to="/generator" className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white" aria-label="Новая генерация">
            <Sparkles className="size-4" />
          </Link>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div key={location.pathname} className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
