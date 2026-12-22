import { API_URL, CLIENT } from '@/lib/config';

/** Erreur renvoyée par l'API (message en français, prêt à afficher). */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
  }
  /** Premier message d'un champ, pour l'afficher sous la saisie. */
  field(name: string): string | undefined {
    return this.fieldErrors[name]?.[0];
  }
}

let token: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setApiToken(value: string | null) {
  token = value;
}

/** Appelé quand le serveur refuse le jeton (expiré, révoqué, mot de passe changé) : retour à la connexion. */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

export function authHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  if (token) h.Authorization = `Bearer ${token}`;
  if (CLIENT) h['x-vmp-client'] = CLIENT;
  return h;
}

type Options = { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'; body?: unknown; form?: FormData };

export async function api<T>(path: string, { method = 'GET', body, form }: Options = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { Accept: 'application/json', ...authHeaders(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, 'network', 'Pas de connexion au serveur. Vérifiez votre réseau et réessayez.');
  }
  const data = (await res.json().catch(() => null)) as
    | (T & { error?: string; message?: string; fieldErrors?: Record<string, string[]> })
    | null;
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    const message =
      data?.message ??
      (res.status === 503 ? 'Le service est en maintenance. Réessayez un peu plus tard.' : res.status === 429 ? 'Trop de requêtes. Patientez un instant.' : 'Une erreur est survenue. Réessayez.');
    throw new ApiError(res.status, data?.error ?? 'error', message, data?.fieldErrors ?? {});
  }
  return data as T;
}

/** Identifiant de pointage créé sur l'appareil (le serveur dédoublonne grâce à lui). */
export function newClientId(): string {
  const rand = () => Math.random().toString(36).slice(2, 10);
  return `m${Date.now().toString(36)}${rand()}${rand()}`;
}

/** Enregistrement d'un pointage, par la même route que le site (file de synchronisation). */
export async function syncOps(ops: object[]) {
  const r = await api<{ results: { clientId: string; ok: boolean; error?: string }[] }>('/api/sync', { method: 'POST', body: { ops } });
  const failed = r.results.find((x) => x.error);
  if (failed?.error) throw new ApiError(400, 'invalid', failed.error.charAt(0).toUpperCase() + failed.error.slice(1) + '.');
  return r;
}
