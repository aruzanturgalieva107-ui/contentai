import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./index.css";
import Layout from "./components/Layout";
import { ToastProvider } from "./components/Toast";
import Analytics from "./pages/Analytics";
import Dashboard from "./pages/Dashboard";
import GenerationDetail from "./pages/GenerationDetail";
import Generator from "./pages/Generator";
import History from "./pages/History";
import Products from "./pages/Products";
import Settings from "./pages/Settings";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="generator" element={<Generator />} />
            <Route path="products" element={<Products />} />
            <Route path="history" element={<History />} />
            <Route path="history/:id" element={<GenerationDetail />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<div className="card p-10 text-center"><p className="font-display text-2xl font-semibold">404</p><p className="mt-2 text-mute">Страница не найдена.</p></div>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  </StrictMode>,
);
