/**
 * Browser- & Server-safe HTML, URL, Pixel, and JSON-LD sanitization helpers.
 * No Node-only imports so Client Components can safely import from here.
 */

const BLOCKED_TAGS_RE = /<\s*(script|iframe|object|embed|svg|math|style|meta|link|base|form|input|button|textarea|select)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>|<\s*(script|iframe|object|embed|svg|math|style|meta|link|base|form|input|button|textarea|select)\b[^>]*\/?>/gi;
const EVENT_HANDLER_RE = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const UNSAFE_ATTR_URI_RE = /\s+(href|src|action|formaction|xlink:href)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*'|[^\s>]*javascript:[^\s>]*)/gi;

export function sanitizeHtml(html) {
    if (!html || typeof html !== 'string') return '';
    return html
        .replace(BLOCKED_TAGS_RE, '')
        .replace(EVENT_HANDLER_RE, '')
        .replace(UNSAFE_ATTR_URI_RE, '');
}

export function getSafeHttpUrl(rawUrl, { allowRelative = true, fallback = '#' } = {}) {
    if (!rawUrl || typeof rawUrl !== 'string') return fallback;
    const trimmed = rawUrl.trim();
    if (!trimmed) return fallback;
    if (allowRelative && (trimmed.startsWith('#') || (trimmed.startsWith('/') && !trimmed.startsWith('//')))) {
        return trimmed;
    }
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.href;
        }
        return fallback;
    } catch {
        return fallback;
    }
}

export function safeJsonLd(data) {
    return JSON.stringify(data)
        .replace(/</g, '\\u003c')
        .replace(/>/g, '\\u003e')
        .replace(/&/g, '\\u0026');
}

export function isValidMetaPixelId(id) {
    return /^\d{6,20}$/.test(String(id || '').trim());
}

export function isValidTiktokPixelId(id) {
    return /^[A-Za-z0-9_-]{6,32}$/.test(String(id || '').trim());
}
