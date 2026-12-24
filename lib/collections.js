/**
 * lib/collections.js
 * Programmatic, high-intent SEO & discovery collection definitions backed by live D1 catalog data.
 */

export const COLLECTIONS = [
    {
        slug: 'gel-blasters',
        shortName: 'Gel Blasters',
        name: 'Best Electric Gel Blasters & Tracers (2026)',
        headline: 'Electric Gel Blasters, Rifles, SMGs & Tracer Kits',
        badge: 'Electric & Manual Blasters',
        description:
            'Shop high-performance electric gel blasters, M416 and AK rifles, compact SMGs, pistols, glowing tracer units, and rechargeable gear. Fast 3–7 day tracked US & worldwide delivery.',
        metaTitle: 'Best Electric Gel Blasters & Tracers (2026) | GumShop',
        match: (p) => {
            const slug = String(p?.storeSlug || '').toLowerCase();
            if (slug === 'the-lkcj-gel-blaster-shop') return true;
            const text = `${p?.category || ''} ${p?.name || ''}`;
            return /gel\s*blaster|water\s*gun|dart\s*blaster|tracer|sight|laser|magazine|battery|3d-printed|protective gear/i.test(text);
        },
        sort: (list) => [...list].sort((a, b) => (Number(b.is_featured) - Number(a.is_featured)) || ((Number(b.price) || 0) - (Number(a.price) || 0))),
        faqs: [
            {
                q: 'What is the best electric gel blaster on GumShop for beginners and gifts?',
                a: 'Compact automatic SMG and M416-style electric gel blasters offer plug-and-play rechargeable batteries, smooth hopper or magazine feeding, and durable nylon housings — ideal for backyard sessions and gifts.'
            },
            {
                q: 'Are 7–8mm gel balls safe and biodegradable?',
                a: 'Yes. Water-hydrated 7–8mm hydrogel balls burst softly on impact and evaporate cleanly outdoors with no staining or plastic litter.'
            },
            {
                q: 'How fast is US and international shipping for gel blasters?',
                a: 'US orders arrive in 3–7 business days via tracked shipping, and worldwide orders arrive in 5–10 business days. Every order over $50 qualifies for free standard shipping.'
            }
        ]
    },
    {
        slug: 'diy-squishy-toys',
        shortName: 'DIY Squishy Toys',
        name: 'Handmade DIY Squishy Toys & Tufu Crafts',
        headline: 'Handmade DIY Squishies, Taba Toys & Cute Desk Collectibles',
        badge: 'Hand-Painted Collectibles',
        description:
            'Discover 115+ slow-rising handmade squishies, hand-painted animal tabas, ragdoll kittens, bunnies, and sensory stress-relief gifts crafted by Squishy Wang Diy.',
        metaTitle: 'Handmade DIY Squishy Toys & Tufu Crafts | GumShop',
        match: (p) => {
            const slug = String(p?.storeSlug || '').toLowerCase();
            if (slug === 'squishy-wang-diy') return true;
            if (slug === 'that-og-hugtaps-shop') return false;
            const text = `${p?.category || ''} ${p?.name || ''}`;
            return /squishy|taba|handmade|sensory/i.test(text);
        },
        sort: (list) => [...list].sort((a, b) => (Number(b.is_featured) - Number(a.is_featured)) || ((Number(b.price) || 0) - (Number(a.price) || 0))),
        faqs: [
            {
                q: 'What makes Squishy Wang Diy handmade squishies different from mass-produced foam toys?',
                a: 'Each piece is individually sculpted and hand-painted in small batches for ultra-soft slow-rebound texture and collector-grade character detail.'
            },
            {
                q: 'Are DIY squishy toys good for sensory stress relief and desk gifts?',
                a: 'Yes. Their soft tactile bounce and compact proportions make them popular for desk fidgeting, sensory relaxation, and gift boxes.'
            },
            {
                q: 'Can I bundle multiple squishies to save or unlock free shipping?',
                a: 'Yes — every product page supports multi-pack bundles, promo codes SAVE20 / SAVE25, and orders reaching $50+ unlock $0.00 tracked US & worldwide shipping.'
            }
        ]
    },
    {
        slug: 'viral-tiktok-gifts',
        shortName: 'Viral TikTok Gifts',
        name: 'Viral TikTok Finds & Unique Gifts Under $50',
        headline: 'Viral TikTok Finds, Drones, Plushies & Gifts Under $50',
        badge: 'Trending Under $50',
        description:
            'Shop trending social-media hits including HauntDrone™ Flying Scare Ghost ($29.99), HugTap™ weighted soothing plushies ($34.99), pocket blasters, and giftable squishies under $50.',
        metaTitle: 'Viral TikTok Gifts & Trending Finds Under $50 | GumShop',
        match: (p) => {
            const slug = String(p?.storeSlug || '').toLowerCase();
            if (slug === 'hauntdrone' || slug === 'that-og-hugtaps-shop') return true;
            const price = Number(p?.price || 0);
            return price > 0 && price < 50;
        },
        sort: (list) => {
            const priorityScore = (p) => {
                const s = String(p?.storeSlug || '').toLowerCase();
                if (s === 'hauntdrone') return 1000;
                if (s === 'that-og-hugtaps-shop') return 900;
                if (p?.is_featured) return 500;
                return 0;
            };
            return [...list].sort((a, b) => {
                const diff = priorityScore(b) - priorityScore(a);
                if (diff !== 0) return diff;
                return (Number(b.reviewCount) || 0) - (Number(a.reviewCount) || 0);
            });
        },
        faqs: [
            {
                q: 'Where can I buy viral TikTok gifts like HauntDrone™ Flying Scare Ghost and HugTap™ Koala?',
                a: 'Both verified flagship products are in stock directly on GumShop.online with instant encrypted Gumroad checkout and 30-day money-back protection.'
            },
            {
                q: 'Can I unlock an extra discount on gifts under $50?',
                a: 'Yes! Apply code SAVE20 at checkout for 20% off, or click any Share button on a product page to unlock 25% off code SAVE25 automatically.'
            },
            {
                q: 'Are all viral gift orders shipped with tracking?',
                a: 'Yes — every US (3–7 business days) and international (5–10 business days) order includes tracking confirmation via /track.'
            }
        ]
    },
    {
        slug: 'free-shipping-deals',
        shortName: 'Free Shipping ($50+)',
        name: 'Free US & Worldwide Shipping Deals ($50+)',
        headline: 'Free Tracked US & Worldwide Shipping Deals ($50+)',
        badge: '$0.00 Shipping Included',
        description:
            'Every featured rifle blaster, tactical kit, and collector bundle priced $50+ ships for $0.00 across the US (3–7d) and worldwide (5–10d), backed by 30-day buyer protection.',
        metaTitle: 'Free US & Worldwide Shipping Deals ($50+) | GumShop',
        match: (p) => Number(p?.price || 0) >= 50,
        sort: (list) => [...list].sort((a, b) => (Number(b.is_featured) - Number(a.is_featured)) || ((Number(b.price) || 0) - (Number(a.price) || 0))),
        faqs: [
            {
                q: 'How does free shipping work on GumShop?',
                a: 'Any single item or combined cart reaching $50.00 or more automatically qualifies for $0.00 tracked standard shipping — no promo code needed.'
            },
            {
                q: 'Does free shipping over $50 apply outside the United States?',
                a: 'Yes. Free tracked delivery at $50+ applies across the United States (3–7 business days) and supported international destinations including CA, GB, AU, DE, FR, and NZ (5–10 business days).'
            },
            {
                q: 'Can I combine free shipping with SAVE20 or SAVE25 promo codes?',
                a: 'Yes! Free shipping is calculated automatically on qualifying orders alongside active promotional discounts and cart VIP tiers.'
            }
        ]
    }
];

export function getCollectionBySlug(slug) {
    if (!slug) return null;
    const clean = String(slug).toLowerCase().trim();
    return COLLECTIONS.find(c => c.slug === clean) || null;
}

export function getCollectionProducts(collection, allProducts = []) {
    if (!collection || !Array.isArray(allProducts)) return [];
    const matched = allProducts.filter(collection.match);
    return typeof collection.sort === 'function' ? collection.sort(matched) : matched;
}
