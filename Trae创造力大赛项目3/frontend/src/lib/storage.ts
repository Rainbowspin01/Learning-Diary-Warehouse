/**
 * 浏览器存储安全读写封装。
 * 统一处理 SSR 环境、无效 JSON、配额超限（如超大 base64 图片）等异常，
 * 避免各业务模块重复书写 try/catch。
 */

export type StorageKind = "local" | "session";

function getStorage(kind: StorageKind): Storage | null {
  if (typeof window === "undefined") return null;
  return kind === "local" ? window.localStorage : window.sessionStorage;
}

export function readStorageJSON<T>(kind: StorageKind, key: string, fallback: T): T {
  const storage = getStorage(kind);
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorageJSON<T>(kind: StorageKind, key: string, value: T): void {
  const storage = getStorage(kind);
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // 配额超限时静默降级为纯内存态
  }
}
