import { supabaseUrl } from "../utils/supabase.ts";

const RASTER_DATA_URL_RE = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_SEGMENT_RE = /[^a-zA-Z0-9_-]/g;
const SAFE_PATH_CHAR_RE = /[^a-zA-Z0-9._-]/g;

/**
 * Sanitizes a single path segment (user ID, doc ID) to prevent path traversal (`..`, `/`, `\`).
 */
export function sanitizeStorageSegment(raw: unknown, fallback = "item"): string {
  const str = typeof raw === "string" ? raw.trim() : "";
  const cleaned = str.replace(SAFE_SEGMENT_RE, "_").replace(/^[._-]+|[._-]+$/g, "").slice(0, 128);
  return cleaned || fallback;
}

/**
 * Sanitizes a multi-segment Supabase Storage object path, rejecting traversal or empty segments.
 */
export function sanitizeStoragePath(rawPath: unknown): string {
  if (typeof rawPath !== "string") return "";
  const segments = rawPath
    .split(/[\\/]+/)
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..")
    .map((seg) => seg.replace(SAFE_PATH_CHAR_RE, "_"))
    .filter((seg) => seg.length > 0 && !seg.startsWith("."));
  return segments.join("/");
}

/**
 * Validates that a remote storage URL strictly targets the configured Supabase project origin
 * and `/storage/v1/object/` endpoint (preventing SSRF / arbitrary external fetch via poisoned DB rows).
 */
export function sanitizeTrustedSupabaseStorageUrl(
  rawUrl: unknown,
  expectedBucket?: string
): string {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed || !supabaseUrl) return "";

  try {
    const trustedBase = new URL(supabaseUrl);
    const parsed = new URL(trimmed);

    const isLocalDevHttp =
      parsed.protocol === "http:" &&
      trustedBase.protocol === "http:" &&
      (trustedBase.hostname === "localhost" || trustedBase.hostname === "127.0.0.1");

    if (parsed.protocol !== "https:" && !isLocalDevHttp) {
      return "";
    }
    if (parsed.origin !== trustedBase.origin) {
      return "";
    }

    const decodedPath = decodeURIComponent(parsed.pathname);
    if (decodedPath.includes("..") || decodedPath.includes("\\")) {
      return "";
    }
    if (!parsed.pathname.startsWith("/storage/v1/object/")) {
      return "";
    }

    if (expectedBucket) {
      const safeBucket = sanitizeStorageSegment(expectedBucket, "");
      const validPrefixes = [
        `/storage/v1/object/public/${safeBucket}/`,
        `/storage/v1/object/sign/${safeBucket}/`,
        `/storage/v1/object/authenticated/${safeBucket}/`,
      ];
      if (!validPrefixes.some((prefix) => parsed.pathname.startsWith(prefix))) {
        return "";
      }
    }

    return parsed.toString();
  } catch {
    return "";
  }
}

/**
 * Restricts profile/banner image URLs to https/http URLs or safe raster base64 data URIs
 * (rejecting javascript:, data:text/html, data:image/svg+xml, etc.).
 */
export function sanitizeSafeImageUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("data:")) {
    if (trimmed.length > 2 * 1024 * 1024) return "";
    return RASTER_DATA_URL_RE.test(trimmed) ? trimmed : "";
  }

  try {
    const base =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://aeromatrix.shadatmahin.site";
    if (!/^(https?:\/\/|\/[^/])/i.test(trimmed)) {
      return "";
    }
    const parsed = new URL(trimmed, base);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return "";
    }
    return trimmed.startsWith("/") ? parsed.pathname + parsed.search : parsed.toString();
  } catch {
    return "";
  }
}

/**
 * Strips path separators, traversal sequences, and control characters from download filenames.
 */
export function sanitizeDownloadFilename(rawName: unknown, fallback = "download.bin"): string {
  const str = typeof rawName === "string" ? rawName : "";
  const baseName = str.split(/[\\/]/).pop() || "";
  const cleaned = baseName
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 120);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return fallback;
  }
  return cleaned;
}

/**
 * Neutralizes spreadsheet formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`) while
 * keeping genuine finite signed numeric strings (e.g. `-5.0`, `+12.5`) intact.
 */
export function neutralizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  if (/^\s*[+-]?\d+(\.\d+)?([eE][+-]?\d+)?\s*$/.test(raw)) {
    return raw;
  }
  if (/^[\t\r ]*[=+\-@]/.test(raw) || /^[\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}
