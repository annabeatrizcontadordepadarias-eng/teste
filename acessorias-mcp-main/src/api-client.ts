import { config } from "./config.js";

export class AcessoriasError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "AcessoriasError";
  }
}

const ERROR_MESSAGES: Record<number, string> = {
  401: "Token da API inválido ou expirado. Verifique a variável ACESSORIAS_API_TOKEN.",
  403: "Acesso negado. O token não tem permissão para este recurso.",
  404: "Registro não encontrado. Verifique se o ID ou CNPJ informado existe no sistema.",
  429: "Limite de requisições atingido. Aguarde alguns segundos e tente novamente.",
  500: "Erro interno no servidor do Acessorias. Tente novamente em instantes.",
  503: "Serviço do Acessorias indisponível no momento. Tente novamente em instantes.",
};

function friendlyError(status: number, raw: string): string {
  return ERROR_MESSAGES[status] ?? `Erro ${status} na API do Acessorias: ${raw}`;
}

// Semáforo: limita chamadas HTTP simultâneas à API do Acessorias.
const MAX_CONCURRENT = 3;
let activeRequests = 0;
const waitQueue: Array<() => void> = [];

// Rate limiter: garante espaçamento mínimo entre disparos, independente de concorrência.
// Cada request "reserva" um slot de tempo ANTES de esperar — sem corrida entre requests.
// 300ms → máximo ~3.3 req/s globais, mesmo com 5+ usuários simultâneos.
const MIN_DISPATCH_GAP_MS = 300;
let nextDispatchAt = 0;

async function withSlot<T>(fn: () => Promise<T>): Promise<T> {
  // Semáforo: aguarda slot de concorrência
  await new Promise<void>((resolve) => {
    if (activeRequests < MAX_CONCURRENT) {
      activeRequests++;
      resolve();
    } else {
      waitQueue.push(() => {
        activeRequests++;
        resolve();
      });
    }
  });

  // Rate limiter: reserva o próximo slot de tempo disponível.
  // Atualizar nextDispatchAt antes do await é crítico: garante que cada request
  // veja o valor já reservado pelo anterior (Node.js executa atomicamente entre awaits).
  const dispatchAt = Math.max(Date.now(), nextDispatchAt);
  nextDispatchAt = dispatchAt + MIN_DISPATCH_GAP_MS;
  const waitMs = dispatchAt - Date.now();
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));

  try {
    return await fn();
  } finally {
    activeRequests--;
    waitQueue.shift()?.();
  }
}

async function fetchWithRetry(
  url: string,
  options: RequestInit,
  retries = 5,
  backoffMs = 2000
): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const response = await fetch(url, { ...options, signal: controller.signal }).finally(() =>
      clearTimeout(timeout)
    );
    if (response.status !== 429 || attempt === retries) return response;
    // Jitter aleatório evita thundering herd: múltiplos usuários que receberam 429
    // ao mesmo tempo não reiniciam sincronizados e causam outra rajada de 429.
    const jitter = Math.floor(Math.random() * 500);
    await new Promise((r) => setTimeout(r, backoffMs * Math.pow(2, attempt) + jitter));
  }
  // Ponto inatingível: a condição `attempt === retries` sempre retorna antes do loop terminar.
  // O caller recebe a Response 429 e lança AcessoriasError via `if (!response.ok)`.
  throw new AcessoriasError(429, ERROR_MESSAGES[429]);
}

export async function apiGet(path: string, params?: Record<string, string>): Promise<unknown> {
  const url = new URL(`${config.acessoriasBaseUrl}${path}`);
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, value);
      }
    }
  }

  return withSlot(async () => {
    const response = await fetchWithRetry(url.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${config.acessoriasApiToken}`,
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new AcessoriasError(response.status, friendlyError(response.status, body));
    }

    if (response.status === 204) return null;

    const text = await response.text();
    if (!text || text.trim() === "" || text.trim() === '""') return null;
    try {
      return JSON.parse(text);
    } catch {
      throw new AcessoriasError(0, `Resposta inválida da API (não é JSON): ${text.slice(0, 120)}`);
    }
  });
}

export async function apiPost(path: string, body: unknown): Promise<unknown> {
  return withSlot(async () => {
    const response = await fetchWithRetry(`${config.acessoriasBaseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.acessoriasApiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new AcessoriasError(response.status, friendlyError(response.status, text));
    }

    if (response.status === 204) return null;

    const text = await response.text();
    if (!text || text.trim() === "" || text.trim() === '""') return null;
    try {
      return JSON.parse(text);
    } catch {
      throw new AcessoriasError(0, `Resposta inválida da API (não é JSON): ${text.slice(0, 120)}`);
    }
  });
}

// Endpoints de requests (criação/edição) exigem multipart/form-data, não JSON.
export async function apiPostForm(path: string, fields: Record<string, string>): Promise<unknown> {
  return withSlot(async () => {
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      if (value !== undefined && value !== "") {
        form.append(key, value);
      }
    }

    const response = await fetchWithRetry(`${config.acessoriasBaseUrl}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.acessoriasApiToken}`,
        // Content-Type omitido: fetch define automaticamente com boundary correto para FormData
      },
      body: form,
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new AcessoriasError(response.status, friendlyError(response.status, text));
    }

    if (response.status === 204) return null;

    const text = await response.text();
    if (!text || text.trim() === "" || text.trim() === '""') return null;
    try {
      return JSON.parse(text);
    } catch {
      throw new AcessoriasError(0, `Resposta inválida da API (não é JSON): ${text.slice(0, 120)}`);
    }
  });
}
