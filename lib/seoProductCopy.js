/**
 * lib/seoProductCopy.js
 * Shared SEO & AI Search product copy, bullet highlights, alt-text,
 * and commerce-taxonomy helper for GumShop.online.
 *
 * Ensures every product has unique, natural, policy-safe copy across:
 * - Supabase product records (create, import, & backfill)
 * - SSR Product Pages (<meta description>, Product JSON-LD, body copy)
 * - ChatGPT / AI Search endpoints (/api/ai/catalog, /llms.txt, /llms-full.txt)
 * - Google Shopping, Pinterest, and Meta XML feeds
 */

import { sanitizeForCommercePolicy } from './feedUtils.js';

function cleanInline(str = '') {
    return String(str || '').replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
}

function deterministicHash(str = '') {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function pickByHash(seedStr, list, offset = 0) {
    if (!Array.isArray(list) || list.length === 0) return '';
    const idx = (deterministicHash(seedStr) + offset) % list.length;
    return list[idx];
}

function detectNiche(product = {}) {
    const raw = `${product.storeSlug || ''} ${product.storeName || ''} ${product.category || ''} ${product.name || ''} ${product.title || ''}`.toLowerCase();
    if (/squishy|handmade|clay|ragdoll|calico|siamese|tabby|bunny|bunnies|kitten|cat|dog|piggy|sheep|koala|duck|bear|panda/.test(raw) && !/hugtap|plush|pillow|heat therapy|remote/.test(raw)) {
        return 'squishy';
    }
    if (/hugtap|plush|pillow|heat therapy|cuddle|snuggl|patting|sleep/.test(raw)) {
        return 'plush';
    }
    if (/drone|haunt|flying|ghost|quadcopter|aerial|propeller/.test(raw)) {
        return 'drone';
    }
    if (/water|soaker|hydro|pool/.test(raw) || /water gun/i.test(product.category || '')) {
        return 'water_blaster';
    }
    if (/sight|laser|light|tracer|muzzle|battery|magazine|drum|hopper|ammo|gel ball|target|vest|goggle|mask|3d-print|accessory|part/.test(raw)) {
        return 'blaster_gear';
    }
    if (/dart|foam|nerf/.test(raw)) {
        return 'dart_blaster';
    }
    if (/blaster|gel|lkcj|m416|ak74|ak47|mp5|mp7|ump|scar|glock|desert eagle|mauser|pistol|rifle|sniper|smg|pdw/.test(raw)) {
        return 'gel_blaster';
    }
    return 'general';
}

function extractProductSpecsContext(product = {}) {
    const rawTitle = cleanInline(product.name || product.title || 'Featured Product');
    const safeTitle = sanitizeForCommercePolicy(rawTitle);
    const category = cleanInline(product.category || 'Featured Collection');
    const safeCategory = sanitizeForCommercePolicy(category);
    const storeName = cleanInline(product.storeName || product.storeSlug || 'GumShop');

    const variantNames = [];
    if (Array.isArray(product.variants)) {
        for (const v of product.variants) {
            const label = cleanInline(typeof v === 'string' ? v : (v?.name || v?.label || v?.title));
            if (label && !/^default title$/i.test(label)) variantNames.push(sanitizeForCommercePolicy(label));
        }
    }
    if (Array.isArray(product.sizes)) {
        for (const s of product.sizes) {
            const label = cleanInline(typeof s === 'string' ? s : (s?.name || s?.label || s?.title));
            if (label && !/^default title$/i.test(label)) variantNames.push(sanitizeForCommercePolicy(label));
        }
    }
    if (Array.isArray(product.options)) {
        for (const opt of product.options) {
            if (opt?.name && Array.isArray(opt.values) && opt.values.length > 0 && !/default/i.test(opt.values[0])) {
                variantNames.push(`${sanitizeForCommercePolicy(opt.name)}: ${opt.values.slice(0, 4).map(v => sanitizeForCommercePolicy(cleanInline(v))).join(', ')}`);
            }
        }
    }

    const uniqueOptions = Array.from(new Set(variantNames)).slice(0, 4);
    const price = Number(product.price || 0);
    const compareAt = Number(product.compareAtPrice || 0);
    const discountPct = (price > 0 && compareAt > price)
        ? Math.round(((compareAt - price) / compareAt) * 100)
        : 0;

    return {
        rawTitle,
        safeTitle,
        category,
        safeCategory,
        storeName,
        uniqueOptions,
        price,
        compareAt,
        discountPct,
        niche: detectNiche(product)
    };
}

function extractTitleSignals(safeTitle = '') {
    const t = safeTitle.toLowerCase();
    const signals = [];
    if (/electric|automatic|auto/.test(t)) signals.push('motorized automatic firing performance');
    if (/blowback/.test(t)) signals.push('realistic mechanical blowback action');
    if (/manual/.test(t)) signals.push('reliable spring-powered manual operation with zero battery dependency');
    if (/led|tracer|glow|light|night|starlit/.test(t)) signals.push('integrated LED illumination for low-light play');
    if (/drum|high[-\s]?capacity|extended/.test(t)) signals.push('high-capacity ammo feeding for longer continuous sessions');
    if (/fold|collapsible|compact|mini|pocket|pdw|scorpion|micro/.test(t)) signals.push('compact lightweight ergonomics built for fast agile handling');
    if (/metal|nylon|alloy|reinforced|skin-feel|pro/.test(t)) signals.push('reinforced tactile construction engineered for durability');
    if (/scope|sight|optic|red dot|holographic|laser/.test(t)) signals.push('precision target acquisition and rail-mount compatibility');
    if (/handmade|hand-painted|craft|custom/.test(t)) signals.push('artisan hand-painted craftsmanship with one-of-a-kind detailing');
    if (/gift|set|box|combo|pack|collection/.test(t)) signals.push('curated gift-ready presentation for collectors and enthusiasts');
    if (/slow[-\s]?ris|squish|soft|taba|silicone|fluffy/.test(t)) signals.push('ultra-soft slow-rebound texture designed for satisfying stress relief');
    if (/battery|usb|rechargeable|lipo|7\.4v|11\.1v/.test(t)) signals.push('consistent rechargeable power output for extended field sessions');
    if (/hydrogel|gel ball|7-8mm|foam dart/.test(t)) signals.push('clean biodegradable or soft-foam indoor/outdoor compatibility');
    if (/camera|1080p|300m|audio/.test(t)) signals.push('long-range wireless control paired with crisp onboard telemetry');
    if (/hugtap|plush|hug|cuddle|snuggl|patting|sleep/.test(t)) signals.push('soothing weighted comfort plush construction designed for relaxation and sleep support');
    if (/remote\s*control|controller/.test(t)) signals.push('intuitive wireless remote operation for effortless hands-free pace adjustment');
    if (/heat\s*therapy|warm/.test(t)) signals.push('gentle soothing warmth functionality tailored for restorative comfort');
    return signals;
}

export function generateCategoryTaxonomy(product = {}) {
    const niche = detectNiche(product);
    if (niche === 'squishy') {
        return {
            googleCategory: 'Arts & Entertainment > Hobbies & Creative Arts > Arts & Crafts',
            metaCategory: 'toys & games > arts & crafts',
            schemaCategory: 'Handmade Collectible & Sensory Toys'
        };
    }
    if (niche === 'plush') {
        return {
            googleCategory: 'Toys & Games > Toys > Stuffed Toys',
            metaCategory: 'toys & games > plush & stuffed toys',
            schemaCategory: 'Comfort Plushies & Sleep Companions'
        };
    }
    if (niche === 'drone') {
        return {
            googleCategory: 'Toys & Games > Toys > Radio Control & Remote Control Toys',
            metaCategory: 'electronics > cameras & drones',
            schemaCategory: 'Remote Control Drones & Props'
        };
    }
    return {
        googleCategory: 'Toys & Games > Toys > Sports & Outdoor Play Toys',
        metaCategory: 'toys & games > outdoor toys',
        schemaCategory: cleanInline(sanitizeForCommercePolicy(product.category || 'Outdoor Action Toys'))
    };
}

export function generateUniqueBulletPoints(product = {}) {
    const ctx = extractProductSpecsContext(product);
    const signals = extractTitleSignals(ctx.safeTitle);
    const isBlasterNiche = ctx.niche === 'gel_blaster' || ctx.niche === 'water_blaster' || ctx.niche === 'dart_blaster' || ctx.niche === 'blaster_gear';
    const sig1 = signals[0] || (
        ctx.niche === 'squishy' ? 'handcrafted soft-touch silicone and artisan paint finish'
        : ctx.niche === 'plush' ? 'ultra-soft huggable plush fabric and comforting weighted balance'
        : ctx.niche === 'drone' ? 'responsive flight stability and lightweight durable frame'
        : isBlasterNiche ? 'balanced weight distribution and responsive trigger feel'
        : 'durable everyday materials and thoughtful ergonomic styling'
    );
    const sig2 = signals[1] || (
        ctx.niche === 'squishy' ? 'pocket-friendly collectible proportions ideal for desk display'
        : ctx.niche === 'plush' ? 'gentle bedside companionship and effortless everyday relaxation'
        : ctx.niche === 'drone' ? 'quick setup ready for themed outdoor events and night flights'
        : isBlasterNiche ? 'smooth feeding reliability built for backyard and arena play'
        : 'reliable out-of-the-box convenience built for daily use or gifting'
    );

    const baseBullets = [];
    if (ctx.niche === 'squishy') {
        baseBullets.push(
            `Model Focus — ${ctx.safeTitle}: Features ${sig1}.`,
            `Artisan Sensory Detail: Crafted with ${sig2} for lasting tactile enjoyment.`,
            `Collectible Store Edition: Sourced directly from ${ctx.storeName} under strict quality inspection.`,
            ctx.uniqueOptions.length > 0
                ? `Available Configurations: Choose from ${ctx.uniqueOptions.join(' • ')}.`
                : `Display & Gift Ready: Protective packaging keeps textures clean and vibrant out of the box.`,
            `30-Day Buyer Guarantee: Ships tracked worldwide within 24–48 hours with free shipping on orders over $50.`
        );
    } else if (ctx.niche === 'plush') {
        baseBullets.push(
            `Comfort Highlight — ${ctx.safeTitle}: Built with ${sig1}.`,
            `Soothing Everyday Utility: Designed for ${sig2}.`,
            `Verified Store Quality: Curated by ${ctx.storeName} with pre-shipment quality inspection.`,
            ctx.uniqueOptions.length > 0
                ? `Selectable Styles & Models: Choose from ${ctx.uniqueOptions.join(' • ')} plus bundle packs.`
                : `Gift-Ready Comfort Edition: Soft stitched exterior arrives sealed and ready to enjoy.`,
            `Fast Tracked Shipping: Dispatched in 24–48 hours, free shipping over $50, and 30-day money-back protection.`
        );
    } else if (ctx.niche === 'drone') {
        baseBullets.push(
            `Flagship Build — ${ctx.safeTitle}: Combines ${sig1}.`,
            `Built to Stand Out: Designed for ${sig2}.`,
            `Direct Creator Fulfillment: Verified inventory from ${ctx.storeName} with pre-shipment testing.`,
            ctx.uniqueOptions.length > 0
                ? `Flight Package Options: Configured with ${ctx.uniqueOptions.join(' • ')}.`
                : `Complete Flight Ready Kit: Packed safely for fast setup and repeatable aerial runs.`,
            `Protected Purchase: 256-bit SSL encrypted checkout, tracked delivery, and 30-day return coverage.`
        );
    } else if (isBlasterNiche) {
        baseBullets.push(
            `${ctx.safeCategory} Highlight — ${ctx.safeTitle}: Engineered with ${sig1}.`,
            `Field-Ready Ergonomics: Built for ${sig2}.`,
            `Verified Store Stock: Curated by ${ctx.storeName} with inspected components prior to dispatch.`,
            ctx.uniqueOptions.length > 0
                ? `Selectable Variants & Bundles: Includes ${ctx.uniqueOptions.join(' • ')} plus multi-pack bundle savings.`
                : `Complete Boxed Setup: Includes core accessories needed for immediate outdoor or target play.`,
            `Fast Tracked Delivery & Guarantee: Dispatched in 24–48 hours, free shipping over $50, and 30-day buyer protection.`
        );
    } else {
        baseBullets.push(
            `Product Highlight — ${ctx.safeTitle}: Built with ${sig1}.`,
            `Everyday Practicality: Designed for ${sig2}.`,
            `Verified Merchant Stock: Curated by ${ctx.storeName} with quality inspection prior to dispatch.`,
            ctx.uniqueOptions.length > 0
                ? `Options & Multi-Pack Savings: Includes ${ctx.uniqueOptions.join(' • ')} plus volume bundles.`
                : `Ready Out of the Box: Cleanly packaged with multi-pack savings options available.`,
            `Fast Tracked Delivery & Guarantee: Dispatched in 24–48 hours, free shipping over $50, and 30-day buyer protection.`
        );
    }

    return baseBullets.slice(0, 5);
}

export function generateUniqueSeoDescription(product = {}) {
    const ctx = extractProductSpecsContext(product);
    const seed = `${product.id || ''}:${ctx.safeTitle}`;
    const signals = extractTitleSignals(ctx.safeTitle);

    const openersSquishy = [
        `Meet the ${ctx.safeTitle}, an artisan sensory collectible crafted by ${ctx.storeName} for collectors and tactile toy enthusiasts.`,
        `Hand-finished with care, the ${ctx.safeTitle} brings charming character and soothing slow-rise texture straight from ${ctx.storeName}.`,
        `Add a distinctive piece to your desk or shelf with the ${ctx.safeTitle} from ${ctx.storeName}, made in small curated batches.`
    ];
    const openersBlaster = [
        `Upgrade your backyard or arena loadout with the ${ctx.safeTitle} in our ${ctx.safeCategory} lineup from ${ctx.storeName}.`,
        `Engineered for smooth performance and standout styling, the ${ctx.safeTitle} is a top pick in ${ctx.storeName}'s ${ctx.safeCategory} collection.`,
        `Designed for enthusiasts seeking reliable ${ctx.safeCategory.toLowerCase()} gear, the ${ctx.safeTitle} delivers balanced handling and durable build quality.`
    ];
    const openersDrone = [
        `Turn heads after dark with the ${ctx.safeTitle} from ${ctx.storeName}, engineered for smooth aerial stability and dramatic visual presence.`,
        `Discover next-level aerial entertainment with the ${ctx.safeTitle} from ${ctx.storeName}, built for responsive flight control and standout effect.`
    ];

    const isBlasterNiche = ctx.niche === 'gel_blaster' || ctx.niche === 'water_blaster' || ctx.niche === 'dart_blaster' || ctx.niche === 'blaster_gear';
    const openersPlush = [
        `Unwind anytime with the ${ctx.safeTitle} from ${ctx.storeName}, crafted for cozy weighted comfort and restorative relaxation.`,
        `Meet the ${ctx.safeTitle} by ${ctx.storeName} — a soothing companion designed to bring warm, gentle comfort to bedtime, study breaks, or couch sessions.`
    ];
    const openersGeneral = [
        `Upgrade your everyday setup with the ${ctx.safeTitle} from ${ctx.storeName}, built for dependable utility and clean minimalist styling.`,
        `Meet the ${ctx.safeTitle} by ${ctx.storeName}, curated for seamless compatibility, durability, and everyday convenience.`
    ];

    const opener = ctx.niche === 'squishy'
        ? pickByHash(seed, openersSquishy)
        : ctx.niche === 'plush'
            ? pickByHash(seed, openersPlush)
            : ctx.niche === 'drone'
                ? pickByHash(seed, openersDrone)
                : isBlasterNiche
                    ? pickByHash(seed, openersBlaster)
                    : pickByHash(seed, openersGeneral);

    const featureSentence = signals.length > 0
        ? `Specifically tailored around ${signals.join(' and ')}, this release stands apart from generic lookalikes with consistent finish and dependable everyday usability.`
        : (ctx.niche === 'squishy'
            ? `Every contour is hand-painted and cured for resilient bounce, making it equally suited for stress relief, gifting, and display collections.`
            : ctx.niche === 'plush'
                ? `Each plush finish pairs ultra-soft fabric with supportive contouring, ideal for bedtime relaxation, travel, and thoughtful gifting.`
                : isBlasterNiche
                    ? `Every assembly is inspected for clean fitment, comfortable grip balance, and reliable performance across casual weekend games or target drills.`
                    : `Each unit is inspected for clean fit, lasting reliability, and straightforward plug-and-play everyday convenience.`);

    const variantSentence = ctx.uniqueOptions.length > 0
        ? `Shoppers can select from ${ctx.uniqueOptions.join('; ')} right on the product page, along with optional 2-pack and 3-pack bundle discounts.`
        : `Available now with optional multi-pack value bundles for solo buyers, duos, or group gifts.`;

    const priceSentence = ctx.discountPct >= 5
        ? `Currently offered at $${ctx.price.toFixed(2)} (down ${ctx.discountPct}% from $${ctx.compareAt.toFixed(2)}).`
        : (ctx.price > 0 ? `Priced at $${ctx.price.toFixed(2)} direct from the merchant catalog.` : '');

    const trustClosers = [
        `All orders ship tracked within 24 to 48 hours, qualify for free delivery over $50, and include encrypted Gumroad checkout with a 30-day money-back guarantee.`,
        `Backed by 256-bit SSL Gumroad checkout, rapid 24–48 hour dispatch with tracking numbers, free shipping on $50+ carts, and 30-day buyer protection.`
    ];
    const closer = pickByHash(seed, trustClosers, 1);

    return [opener, featureSentence, variantSentence, priceSentence, closer]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Returns unified, guaranteed non-empty SEO metadata, body description,
 * bullet highlights, alt text, and product taxonomy for any product.
 */
export function getSeoCopyForProduct(product = {}) {
    const ctx = extractProductSpecsContext(product);
    const taxonomy = generateCategoryTaxonomy(product);

    const existingRawDesc = cleanInline(product.description || '');
    const safeExistingDesc = existingRawDesc ? sanitizeForCommercePolicy(existingRawDesc) : '';
    const isGenericBoilerplate = /engineered with premium grade materials|engineered for performance, comfort, and premium everyday utility|curated viral essentials/i.test(safeExistingDesc);
    const hasSubstantialDesc = safeExistingDesc.length >= 100 && !isGenericBoilerplate;

    const description = hasSubstantialDesc
        ? safeExistingDesc
        : generateUniqueSeoDescription(product);

    const existingBullets = (Array.isArray(product.bulletPoints) && product.bulletPoints.length > 0)
        ? product.bulletPoints.map(b => sanitizeForCommercePolicy(cleanInline(b))).filter(Boolean)
        : (Array.isArray(product.bullets) && product.bullets.length > 0
            ? product.bullets.map(b => sanitizeForCommercePolicy(cleanInline(b))).filter(Boolean)
            : []);

    const bulletPoints = existingBullets.length > 0
        ? existingBullets.slice(0, 6)
        : generateUniqueBulletPoints(product);

    const shortMetaDescription = `${description.slice(0, 152).replace(/\s+\S*$/, '')}...`;

    const altText = ctx.safeCategory && ctx.safeCategory !== 'Featured Collection' && ctx.safeCategory !== 'General'
        ? `${ctx.safeTitle} — ${ctx.safeCategory} by ${ctx.storeName}`
        : `${ctx.safeTitle} by ${ctx.storeName}`;

    return {
        safeTitle: ctx.safeTitle,
        description,
        shortMetaDescription,
        bulletPoints,
        altText,
        hasOriginalDescription: hasSubstantialDesc,
        ...taxonomy
    };
}

/**
 * Enriches a product object before saving to Supabase so newly created or imported
 * products immediately receive unique AI/SEO descriptions & highlights if empty.
 * Optionally uses GEMINI_API_KEY or OPENAI_API_KEY if configured in runtime env.
 */
export async function ensureProductSeoCopy(product = {}, opts = {}) {
    const { useLlmIfAvailable = false } = opts;
    const seo = getSeoCopyForProduct(product);

    let finalDesc = (product.description && cleanInline(product.description).length >= 40)
        ? product.description
        : seo.description;
    let finalBullets = (Array.isArray(product.bulletPoints) && product.bulletPoints.length > 0)
        ? product.bulletPoints
        : (Array.isArray(product.bullets) && product.bullets.length > 0 ? product.bullets : seo.bulletPoints);

    if (useLlmIfAvailable && !seo.hasOriginalDescription) {
        const geminiKey = process.env.GEMINI_API_KEY;
        const openaiKey = process.env.OPENAI_API_KEY;
        const prompt = `Write a unique, SEO-friendly 140-word e-commerce product description and 5 concise bullet points (JSON {"description": "...", "bulletPoints": [...]}) for "${seo.safeTitle}" in category "${seo.schemaCategory}" sold by "${cleanInline(product.storeName || 'GumShop')}". Avoid firearm/weapon terms; use toy blaster / sport blaster phrasing.`;

        try {
            if (openaiKey) {
                const res = await fetch('https://api.openai.com/v1/chat/completions', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
                    body: JSON.stringify({
                        model: 'gpt-4o-mini',
                        response_format: { type: 'json_object' },
                        messages: [{ role: 'user', content: prompt }],
                        temperature: 0.7
                    })
                });
                if (res.ok) {
                    const json = await res.json();
                    const parsed = JSON.parse(json?.choices?.[0]?.message?.content || '{}');
                    if (parsed.description) finalDesc = sanitizeForCommercePolicy(cleanInline(parsed.description));
                    if (Array.isArray(parsed.bulletPoints) && parsed.bulletPoints.length > 0) {
                        finalBullets = parsed.bulletPoints.slice(0, 5).map(b => sanitizeForCommercePolicy(cleanInline(b)));
                    }
                }
            } else if (geminiKey) {
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }] }],
                        generationConfig: { responseMimeType: 'application/json' }
                    })
                });
                if (res.ok) {
                    const json = await res.json();
                    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
                    const parsed = JSON.parse(text);
                    if (parsed.description) finalDesc = sanitizeForCommercePolicy(cleanInline(parsed.description));
                    if (Array.isArray(parsed.bulletPoints) && parsed.bulletPoints.length > 0) {
                        finalBullets = parsed.bulletPoints.slice(0, 5).map(b => sanitizeForCommercePolicy(cleanInline(b)));
                    }
                }
            }
        } catch {}
    }

    return {
        ...product,
        description: finalDesc,
        bulletPoints: finalBullets,
        bullets: finalBullets
    };
}

/**
 * Shared SEO & High-CTR metadata builder for /shop/[username] and /creator/[username].
 * Automatically elevates single-product spotlight stores (e.g. hauntdrone) to include
 * product name + price + "Buy Online" intent in SERP <title> & <meta description>.
 */
export function buildStorefrontMetadata({ store, products = [], username = '', page = 1, routePrefix = 'shop' }) {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const isCreator = routePrefix === 'creator';

    if (!store) {
        return {
            title: { absolute: isCreator ? 'Creator Not Found | GumShop.online' : 'Store Not Found | GumShop.online' },
            description: isCreator
                ? 'The requested creator bio page could not be found.'
                : 'The requested creator or merchant store could not be found.'
        };
    }

    const canonicalSlug = store.username || username;
    const rawName = String(store.name || canonicalSlug).trim();
    const hero = Array.isArray(products) && products.length > 0 ? products[0] : null;
    const isSingleSpotlight = page === 1 && Boolean(hero?.name) && (products.length === 1 || store.singleProductStore);

    let title;
    let description;

    if (isSingleSpotlight) {
        const heroName = sanitizeForCommercePolicy(cleanInline(hero.name));
        const hasPrice = hero.price !== undefined && hero.price !== null && hero.price !== '';
        const heroPrice = hasPrice ? Number(hero.price).toFixed(2) : '';
        const suffix = heroPrice ? ` ($${heroPrice}) — Buy Online | GumShop` : ' — Buy Online | GumShop';
        const maxHeroLen = Math.max(20, 62 - suffix.length);
        const clippedHero = heroName.length > maxHeroLen ? `${heroName.slice(0, maxHeroLen - 1).trim()}…` : heroName;
        title = `${clippedHero}${suffix}`;

        const storeSpecs = store.description ? cleanInline(store.description).slice(0, 85) : '';
        const storeTag = rawName.toLowerCase() !== heroName.toLowerCase() ? ` at ${rawName}` : '';
        description = `Where to buy ${heroName}${heroPrice ? ` ($${heroPrice}, In Stock)` : ''}${storeTag}. ${storeSpecs ? `${storeSpecs}. ` : ''}Tracked US (3–7d) & worldwide shipping, 30-day guarantee.`;
    } else {
        const pageSuffix = page > 1 ? ` — Page ${page}` : '';
        const maxLen = isCreator ? 36 : 34;
        const clippedName = rawName.length > maxLen ? `${rawName.slice(0, maxLen - 1).trim()}…` : rawName;
        title = isCreator
            ? `${clippedName} — Creator Store | GumShop`
            : `${clippedName}${pageSuffix} — Store | GumShop`;
        description = store.description
            ? `${cleanInline(store.description).slice(0, 150)}... Browse verified products with fast delivery, buyer protection, and direct Gumroad checkout.`
            : (isCreator
                ? `Official creator bio and verified product showcase for ${rawName}.`
                : `Shop official products from ${rawName}. Verified authentic quality and secure checkout.`);
    }

    const imageUrl = hero?.image || store.logo_url || store.avatar || `${baseUrl}/favicon.svg`;
    const baseCanonical = `${baseUrl}/${routePrefix}/${encodeURIComponent(canonicalSlug)}`;
    const canonical = page > 1 ? `${baseCanonical}?page=${page}` : baseCanonical;

    return {
        title: { absolute: title },
        description,
        alternates: { canonical },
        openGraph: {
            title,
            description,
            url: canonical,
            siteName: 'GumShop.online',
            images: [{ url: imageUrl, width: 600, height: 600, alt: rawName }],
            type: isCreator ? 'profile' : 'website'
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description,
            images: [imageUrl]
        }
    };
}
