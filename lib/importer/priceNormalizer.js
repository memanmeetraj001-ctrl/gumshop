/**
 * Universal Price Normalizer & High-Res Image Resolver
 * Prevents pricing issues (such as cents imported as integers or stripped decimals),
 * normalizes international currency formats, and maximizes image fidelity.
 */

// Common non-product keywords to exclude from store catalogs
const JUNK_KEYWORDS = [
    'shipping protection',
    'route package',
    'package protection',
    'transit insurance',
    'navidium',
    'order protection',
    'gift card',
    'e-gift card',
    'voucher',
    'tip',
    'tips',
    'gratuity',
    'donation',
    'custom order',
    'deposit',
    'down payment',
    'partial payment',
    'advance payment',
    'booking fee',
    'draft',
    'test product',
    'do not buy',
    'extended warranty',
    'warranty protection',
    'gift wrap',
    'gift wrapping'
];

/**
 * Normalizes any raw price input (string, number, object, cents, currency string) into standard float dollars/units.
 * Correctly handles:
 * - "99.99" -> 99.99
 * - "$99.99" -> 99.99
 * - "99,99 €" -> 99.99 (European comma decimal)
 * - "1,299.99" -> 1299.99
 * - "1.299,99" -> 1299.99
 * - 9999 (cents) -> 99.99 if autoDetectCents or isCents option is enabled
 */
export function normalizeProductPrice(rawVal, options = {}) {
    if (rawVal === null || rawVal === undefined) return 0;

    // Handle object representations (e.g. { amount: "99.99", currencyCode: "USD" })
    if (typeof rawVal === 'object') {
        rawVal = rawVal.amount ?? rawVal.value ?? rawVal.price ?? 0;
    }

    let str = String(rawVal).trim();
    if (!str) return 0;

    // Currency detection & conversion rates (relative to USD)
    const rawLower = String(rawVal).toLowerCase();
    const curr = (options.currency || '').toUpperCase();
    const isINR = curr === 'INR' || rawLower.includes('rs') || rawLower.includes('inr') || String(rawVal).includes('₹');
    const isEUR = curr === 'EUR' || rawLower.includes('eur') || String(rawVal).includes('€');
    const isGBP = curr === 'GBP' || rawLower.includes('gbp') || String(rawVal).includes('£');
    const isJPY = curr === 'JPY' || rawLower.includes('jpy') || rawLower.includes('yen') || String(rawVal).includes('¥');

    // Strip currency abbreviations with trailing dots (e.g. "Rs.", "inr.", "usd.")
    str = str.replace(/\b(?:rs|inr|usd|cad|eur|gbp|aud|jpy)\.?/gi, '');

    // Strip currency symbols and letters, keeping digits, commas, dots, dashes
    str = str.replace(/[$€£₹¥A-Za-z\s]/g, '');

    // Case 1: Both comma and dot present (e.g. "1,299.99" or "1.299,99")
    if (str.includes(',') && str.includes('.')) {
        if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
            // European standard: 1.299,99 -> 1299.99
            str = str.replace(/\./g, '').replace(',', '.');
        } else {
            // US standard: 1,299.99 -> 1299.99
            str = str.replace(/,/g, '');
        }
    } 
    // Case 2: Only comma present (e.g. "99,99" or "1,200")
    else if (str.includes(',')) {
        const parts = str.split(',');
        // If 2 digits after comma, it's a decimal separator (e.g. "99,99" or "19,50")
        if (parts.length === 2 && parts[1].length === 2) {
            str = str.replace(',', '.');
        } else {
            // Thousand separator: "1,000" -> "1000"
            str = str.replace(/,/g, '');
        }
    }

    let num = parseFloat(str);
    if (isNaN(num) || num < 0) return 0;

    // Case 3: Cents heuristic or explicit cents flag
    // Converts raw integer cents (e.g. 9999 -> 99.99, 4500 -> 45.00, 2999 -> 29.99)
    // For INR (Rs. 5,300), do NOT divide by 100 as 5300 Rs is the authentic currency unit
    const hadExplicitDecimal = str.includes('.');
    const isAlreadyUsd = curr === 'USD' || options.alreadyNormalized === true;
    const shouldAutoConvert = !hadExplicitDecimal && !isINR && !isAlreadyUsd && options.autoDetectCents !== false && Number.isInteger(num) && num >= 1000;
    if (options.isCents || shouldAutoConvert) {
        num = num / 100;
    }

    // Auto-convert foreign currencies to standard USD if convertToUsd option is set or autoCurrency/autoConvert is enabled
    if (options.convertToUsd || options.targetCurrency === 'USD' || options.autoConvert) {
        if (isINR) {
            // 1 USD ~ 86.5 INR (Rs. 5300 ~ $61.27)
            num = num / 86.5;
        } else if (isEUR) {
            num = num * 1.08;
        } else if (isGBP) {
            num = num * 1.29;
        } else if (isJPY) {
            num = num / 152;
        }
    }

    return Math.round(num * 100) / 100;
}

/**
 * Strips Shopify thumbnail dimensions to request maximum available image resolution.
 * e.g. "https://cdn.shopify.com/.../shoe_small.jpg" -> "https://cdn.shopify.com/.../shoe.jpg"
 * e.g. "https://cdn.shopify.com/.../shoe_300x300.jpg" -> "https://cdn.shopify.com/.../shoe_master.jpg"
 */
export function upgradeShopifyImageUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    let url = rawUrl
        .replace(/&amp;/gi, '&')
        .replace(/&#x26;/gi, '&')
        .replace(/&#38;/gi, '&')
        .trim();

    if (url.startsWith('//')) {
        url = 'https:' + url;
    }

    if (url.includes('cdn.shopify.com') || url.includes('/cdn/shop/')) {
        const [base, query = ''] = url.split('?');
        const cleaned = base
            .replace(/_(?:pico|icon|thumb|small|compact|medium|large|grande|100x100|200x200|300x300|400x400|500x500|600x600|800x800|1024x1024|2048x2048)\.([a-zA-Z0-9]+)$/i, '_master.$1');
        if (!query) return cleaned;
        const upgradedQuery = query.replace(/(^|&)width=(\d+)/gi, (_, prefix, w) => (parseInt(w, 10) < 1200 ? `${prefix}width=1600` : `${prefix}width=${w}`));
        return `${cleaned}?${upgradedQuery}`;
    }

    return url;
}

/**
 * Determines whether a detected product is valid and clean (non-junk, non-tip, has image).
 */
export function isCleanCatalogProduct(name, price, image) {
    if (!name || typeof name !== 'string') return false;
    const lowerName = name.toLowerCase().trim();
    if (lowerName.length < 2) return false;

    // Check for junk keywords
    for (const kw of JUNK_KEYWORDS) {
        if (lowerName.includes(kw)) return false;
    }

    const numPrice = typeof price === 'number' ? price : parseFloat(price);
    if (isNaN(numPrice) || numPrice <= 0) return false;

    if (!image || typeof image !== 'string' || (!image.startsWith('http') && !image.startsWith('//'))) {
        return false;
    }

    return true;
}

/**
 * Slashes a product price by any given percentage (e.g. 10 for 10%, 25 for 25%, 50 for 50%).
 * - Enforces minimum price floor of $1.00.
 * - Sets or preserves compareAtPrice to the higher of existingComparePrice or originalPrice,
 *   enabling genuine strike-through discount display for buyers.
 */
export function applyPriceSlash(price, slashPercent, existingComparePrice = 0) {
    const original = typeof price === 'number' ? price : parseFloat(price) || 0;
    const percent = parseFloat(slashPercent) || 0;
    if (percent <= 0 || original <= 0) {
        return {
            price: Math.max(1.00, Math.round(original * 100) / 100),
            compareAtPrice: existingComparePrice ? Math.round(existingComparePrice * 100) / 100 : 0
        };
    }
    const clampedPercent = Math.min(Math.max(percent, 0), 99);
    const slashed = Math.max(1.00, Math.round(original * (1 - clampedPercent / 100) * 100) / 100);
    const compare = existingComparePrice && existingComparePrice > original 
        ? Math.round(existingComparePrice * 100) / 100 
        : Math.round(original * 100) / 100;

    return {
        price: slashed,
        compareAtPrice: compare
    };
}
