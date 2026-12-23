/**
 * lib/productOptions.js
 * 
 * Standardized option extraction and price delta calculation across all product schemas
 * (variants, sizes, Shopify options, customBundles).
 */

export function normalizeProductOptions(product) {
    if (!product) return { hasOptions: false, optionsList: [], hasBundles: false, rawVariants: [] };

    // 1. Check custom variants (excluding single dummy "Default Title")
    const rawVariants = Array.isArray(product.variants) ? product.variants.filter(v => {
        if (!v) return false;
        const vTitle = String(v.name || v.title || v.label || '').trim().toLowerCase();
        return vTitle && vTitle !== 'default title';
    }) : [];

    // 2. Check wearable / custom sizes
    const rawSizes = Array.isArray(product.sizes) ? product.sizes : [];

    // 3. Check Shopify options: [{ name: 'Color', values: ['Pink', 'White'] }]
    let rawOptionsList = [];
    if (Array.isArray(product.options) && product.options.length > 0) {
        product.options.forEach(opt => {
            if (Array.isArray(opt?.values)) {
                rawOptionsList.push(...opt.values);
            } else if (typeof opt === 'string' && opt.toLowerCase() !== 'title' && opt.toLowerCase() !== 'default title') {
                rawOptionsList.push(opt);
            }
        });
    }

    // Candidate list of labels
    const candidateList = rawVariants.length > 0
        ? rawVariants.map(v => typeof v === 'string' ? v : (v.name || v.label || v.title || String(v)))
        : (rawSizes.length > 0
            ? rawSizes.map(s => typeof s === 'string' ? s : (s.name || s.label || s.title || String(s)))
            : rawOptionsList);

    const uniqueOptions = Array.from(new Set(candidateList.filter(Boolean)));
    const hasBundleOptions = Array.isArray(product.customBundles) && product.customBundles.length > 1;
    const hasOptions = uniqueOptions.length > 1 || (uniqueOptions.length >= 1 && hasBundleOptions) || hasBundleOptions;

    return {
        hasOptions,
        optionsList: uniqueOptions,
        hasBundles: hasBundleOptions,
        rawVariants
    };
}

export function getProductVariantPricing(product, variantOrSizeOrName) {
    const basePrice = parseFloat(product?.price !== undefined && product?.price !== null && product?.price !== '' ? product.price : 52.99);
    if (!variantOrSizeOrName || !product) {
        return { effectivePrice: basePrice, priceDelta: 0, matchedVariant: null, matchedImage: '' };
    }

    const isObj = typeof variantOrSizeOrName === 'object';
    const targetId = isObj && variantOrSizeOrName.id ? String(variantOrSizeOrName.id) : '';
    const targetSku = isObj && variantOrSizeOrName.sku ? String(variantOrSizeOrName.sku).toLowerCase() : '';
    const rawLabel = isObj
        ? (variantOrSizeOrName.name || variantOrSizeOrName.label || variantOrSizeOrName.title || '')
        : String(variantOrSizeOrName);
    const cleanName = normMatchKey(rawLabel);

    const rawVariants = Array.isArray(product.variants) ? product.variants.filter(Boolean) : [];
    const variantRawPrices = rawVariants.map(v => parseFloat(v.price || 0)).filter(p => p > 0);
    const baseV0Price = parseFloat(rawVariants[0]?.price || 0);
    const allVariantsShareSamePrice = variantRawPrices.length <= 1 ||
        variantRawPrices.every(p => Math.abs(p - variantRawPrices[0]) < 0.01);

    const allHaveExplicitDelta = rawVariants.length > 0 && rawVariants.every(
        v => v.priceDelta !== undefined && v.priceDelta !== null && !isNaN(parseFloat(v.priceDelta))
    );
    const minExplicitDelta = allHaveExplicitDelta
        ? Math.min(...rawVariants.map(v => Math.max(0, parseFloat(v.priceDelta))))
        : 0;

    // 1. Check product.variants
    if (rawVariants.length > 0) {
        const matched = rawVariants.find(v => {
            if (targetId && v.id && String(v.id) === targetId) return true;
            if (targetSku && v.sku && String(v.sku).toLowerCase() === targetSku) return true;
            if (!cleanName) return false;
            const vName = normMatchKey(v.name || v.label || v.title || '');
            return vName === cleanName || vName.includes(cleanName) || cleanName.includes(vName);
        });
        if (matched) {
            const vPrice = parseFloat(matched.price || 0);
            let priceDelta = 0;

            if (allVariantsShareSamePrice) {
                // Uniform-price variants never carry a base upcharge above product.price
                priceDelta = 0;
            } else if (matched.priceDelta !== undefined && matched.priceDelta !== null && !isNaN(parseFloat(matched.priceDelta))) {
                const rawDelta = Math.max(0, parseFloat(matched.priceDelta));
                priceDelta = Math.max(0, Math.round((rawDelta - minExplicitDelta) * 100) / 100);
            } else if (matched.effectivePrice !== undefined && matched.effectivePrice !== null && !isNaN(parseFloat(matched.effectivePrice))) {
                priceDelta = Math.max(0, Math.round((parseFloat(matched.effectivePrice) - basePrice) * 100) / 100);
            } else if (baseV0Price > 0 && vPrice > baseV0Price) {
                const discountRatio = (baseV0Price > 0 && basePrice > 0 && basePrice < baseV0Price) ? (basePrice / baseV0Price) : 1;
                priceDelta = Math.round((vPrice - baseV0Price) * discountRatio * 100) / 100;
            } else if (vPrice > basePrice && (!baseV0Price || baseV0Price === 0)) {
                priceDelta = Math.round((vPrice - basePrice) * 100) / 100;
            }

            return {
                effectivePrice: Math.round((basePrice + priceDelta) * 100) / 100,
                priceDelta,
                matchedVariant: matched,
                matchedImage: matched.image || resolveVariantImage(product, matched)
            };
        }
    }

    // 2. Check product.sizes
    if (Array.isArray(product.sizes) && product.sizes.length > 0) {
        const rawSizes = product.sizes.filter(Boolean);
        const allSizesShareSameDelta = rawSizes.length <= 1 ||
            rawSizes.every(s => Math.abs(parseFloat(s.priceDelta || 0) - parseFloat(rawSizes[0]?.priceDelta || 0)) < 0.01);
        const matched = rawSizes.find(s => {
            if (targetId && s.id && String(s.id) === targetId) return true;
            if (!cleanName) return false;
            const sName = normMatchKey(s.name || s.label || s.title || '');
            return sName === cleanName || sName.includes(cleanName) || cleanName.includes(sName);
        });
        if (matched) {
            const rawDelta = parseFloat(matched.priceDelta) || 0;
            const minSizeDelta = Math.min(...rawSizes.map(s => Math.max(0, parseFloat(s.priceDelta) || 0)));
            const priceDelta = (allSizesShareSameDelta || allVariantsShareSamePrice)
                ? 0
                : Math.max(0, Math.round((rawDelta - minSizeDelta) * 100) / 100);
            return {
                effectivePrice: Math.round((basePrice + priceDelta) * 100) / 100,
                priceDelta,
                matchedVariant: matched,
                matchedImage: matched.image || resolveVariantImage(product, matched)
            };
        }
    }

    // 3. Fallback when caller passed an unattached synthetic size/variant object
    if (isObj && variantOrSizeOrName.priceDelta !== undefined && !allVariantsShareSamePrice) {
        const priceDelta = Math.max(0, parseFloat(variantOrSizeOrName.priceDelta) || 0);
        return {
            effectivePrice: Math.round((basePrice + priceDelta) * 100) / 100,
            priceDelta,
            matchedVariant: variantOrSizeOrName,
            matchedImage: variantOrSizeOrName.image || resolveVariantImage(product, rawLabel)
        };
    }

    return { effectivePrice: basePrice, priceDelta: 0, matchedVariant: null, matchedImage: resolveVariantImage(product, rawLabel) };
}

function normMatchKey(val) {
    return String(val || '').toLowerCase().replace(/[\s\-_/×x]+/g, ' ').trim();
}

/**
 * Resolves the exact dedicated photo URL for a selected product option or variant object.
 */
export function resolveVariantImage(product, variantOrName, fallbackImage = '') {
    if (!product) return fallbackImage;

    if (variantOrName && typeof variantOrName === 'object') {
        if (variantOrName.image && typeof variantOrName.image === 'string') return variantOrName.image;
        const candidateName = variantOrName.name || variantOrName.title || variantOrName.label || '';
        const candidateId = variantOrName.id ? String(variantOrName.id) : '';
        if (candidateId && Array.isArray(product.variants)) {
            const byId = product.variants.find(v => v && String(v.id) === candidateId && v.image);
            if (byId) return byId.image;
        }
        variantOrName = candidateName;
    }

    const rawName = String(variantOrName || '').trim();
    if (!rawName) return fallbackImage;
    const key = normMatchKey(rawName);

    const searchLists = [
        Array.isArray(product.variants) ? product.variants : [],
        Array.isArray(product.sizes) ? product.sizes : []
    ];

    // Exact match first, then substring match
    for (const list of searchLists) {
        const exact = list.find(item => item?.image && normMatchKey(item.name || item.label || item.title) === key);
        if (exact) return exact.image;
    }
    for (const list of searchLists) {
        const partial = list.find(item => {
            if (!item?.image) return false;
            const iKey = normMatchKey(item.name || item.label || item.title);
            return iKey && (iKey === key || iKey.includes(key) || key.includes(iKey));
        });
        if (partial) return partial.image;
    }

    if (product.optionImages && typeof product.optionImages === 'object') {
        if (product.optionImages[rawName]) return product.optionImages[rawName];
        for (const [k, url] of Object.entries(product.optionImages)) {
            if (url && normMatchKey(k) === key) return url;
        }
    }

    return fallbackImage;
}

/**
 * Returns a deduplicated gallery array combining main images, product.images, and all variant/size photos.
 */
export function getMergedProductImages(product, placeholderUrl = '') {
    if (!product) return placeholderUrl ? [placeholderUrl] : [];
    const urls = [];
    const addUrl = (u) => {
        if (typeof u === 'string' && u.trim()) {
            const normalized = u.trim().startsWith('http://') ? u.trim().replace('http://', 'https://') : u.trim();
            if (!urls.includes(normalized)) urls.push(normalized);
        }
    };

    addUrl(product.image);
    if (Array.isArray(product.images)) product.images.forEach(addUrl);
    if (Array.isArray(product.variants)) product.variants.forEach(v => addUrl(v?.image));
    if (Array.isArray(product.sizes)) product.sizes.forEach(s => addUrl(s?.image));
    if (product.optionImages && typeof product.optionImages === 'object') {
        Object.values(product.optionImages).forEach(addUrl);
    }

    if (urls.length === 0 && placeholderUrl) urls.push(placeholderUrl);
    return urls;
}
