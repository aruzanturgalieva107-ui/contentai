// Клиент REST API. Все запросы идут на свой backend (/api), ключ Gemini здесь не используется.
import { friendlyError } from "./errors";
import type {
  Analytics,
  AppSettings,
  GenerateRequest,
  GeneratedContent,
  Generation,
  GenerationList,
  Product,
  ProductInput,
  SettingsResponse,
} from "./types";

export class ApiError extends Error {
  status: number;
  generationId?: number;
  constructor(message: string, status: number, generationId?: number) {
    super(message);
    this.status = status;
    this.generationId = generationId;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: init.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiError(friendlyError("", 0), 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data && typeof data.detail === "string" ? data.detail : `Ошибка сервера (${res.status})`;
    throw new ApiError(friendlyError(detail, res.status), res.status, data?.generation_id);
  }
  return data as T;
}

const qs = (params: Record<string, string | number | null | undefined>) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== "" && v !== null && v !== undefined) p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const api = {
  products: {
    list: (search = "", category = "") => request<Product[]>(`/api/products${qs({ search, category })}`),
    get: (id: number) => request<Product>(`/api/products/${id}`),
    create: (data: ProductInput) => request<Product>("/api/products", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: ProductInput) =>
      request<Product>(`/api/products/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/api/products/${id}`, { method: "DELETE" }),
    importCsv: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return request<{ created: number; errors: { row: number; message: string }[] }>("/api/products/import", {
        method: "POST",
        body: form,
      });
    },
  },
  generations: {
    create: (data: GenerateRequest) =>
      request<Generation>("/api/generations", { method: "POST", body: JSON.stringify(data) }),
    list: (params: { search?: string; platform?: string; status?: string; product_id?: number | null; limit?: number; offset?: number }) =>
      request<GenerationList>(`/api/generations${qs(params)}`),
    get: (id: number) => request<Generation>(`/api/generations/${id}`),
    update: (id: number, data: { result?: GeneratedContent; rating?: number; reset_to_original?: boolean }) =>
      request<Generation>(`/api/generations/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    remove: (id: number) => request<void>(`/api/generations/${id}`, { method: "DELETE" }),
    exportUrl: (id: number, format: "txt" | "md" | "json") => `/api/generations/${id}/export?format=${format}`,
    historyCsvUrl: (params: { search?: string; platform?: string; status?: string }) =>
      `/api/generations/export.csv${qs(params)}`,
  },
  analytics: (days: number) => request<Analytics>(`/api/analytics/summary?days=${days}`),
  settings: {
    get: () => request<SettingsResponse>("/api/settings"),
    save: (data: AppSettings) => request<SettingsResponse>("/api/settings", { method: "PUT", body: JSON.stringify(data) }),
    test: () =>
      request<{
        ok: boolean;
        models: string[];
        current_model: string;
        current_model_works: boolean;
        probe_error: string | null;
        probe_latency_ms: number | null;
      }>("/api/settings/test", { method: "POST" }),
  },
};
