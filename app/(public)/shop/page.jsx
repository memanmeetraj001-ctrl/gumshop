import { safeJsonLd } from '@/lib/sanitize';
import { getAllProductsWithStores, toCatalogCardProduct } from '@/lib/db/products';
import { getAllStores } from '@/lib/db/stores';
import ShopCatalogClient from './ShopCatalogClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const PAGE_SIZE = 48;

function filterCatalog(products, { store = '', category = '', search = '' }) {
    let list = Array.isArray(products) ? products : [];
    if (store) {
        const cleanTarget = store.toLowerCase().replace(/^store_/, '');
        list = list.filter(p => (p.storeSlug || p.storeId || '').toLowerCase().replace(/^store_/, '') === cleanTarget);
    }
    if (category && category !== 'All') {
        list = list.filter(p => p.category === category);
    }
    if (search && search.trim()) {
        const q = search.toLowerCase().trim();
        list = list.filter(p =>
            (p.name && p.name.toLowerCase().includes(q)) ||
            (p.description && p.description.toLowerCase().includes(q)) ||
            (p.category && p.category.toLowerCase().includes(q)) ||
            (p.storeName && p.storeName.toLowerCase().includes(q))
        );
    }
    return list;
}

function buildCanonicalUrl(baseUrl, { page = 1, category = '', store = '' }) {
    const params = new URLSearchParams();
    if (store) params.set('store', store);
    if (category && category !== 'All') params.set('category', category);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    return qs ? `${baseUrl}/shop?${qs}` : `${baseUrl}/shop`;
}

export async function generateMetadata({ searchParams }) {
    const sp = await searchParams;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const page = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
    const category = sp?.category || '';
    const store = sp?.store || '';

    const pageSuffix = page > 1 ? ` — Page ${page}` : '';
    const prefix = category && category !== 'All'
        ? `${category}${pageSuffix} | Shop Curated Deals`
        : `Shop All Products${pageSuffix} — Full Verified Catalog`;

    const title = `${prefix} | GumShop.online`;
    const description = category && category !== 'All'
        ? `Browse verified ${category} products on GumShop.online. Fast tracked worldwide shipping, 30-day money-back guarantee, and encrypted Gumroad checkout.`
        : `Browse all curated products across verified creator storefronts on GumShop.online — gel blasters, artisan handmade collectibles, and viral gadgets.`;

    const canonical = buildCanonicalUrl(baseUrl, { page, category, store });

    return {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title,
            description,
            url: canonical,
            siteName: 'GumShop.online',
            type: 'website'
        }
    };
}

export default async function ShopCatalogPage({ searchParams }) {
    const sp = await searchParams;
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    const queryCat = sp?.category || 'All';
    const querySearch = sp?.q || sp?.search || '';
    const queryStore = sp?.store || '';
    const requestedPage = Math.max(1, parseInt(sp?.page || '1', 10) || 1);

    const [allProducts, rawStores] = await Promise.all([
        getAllProductsWithStores().catch(() => []),
        getAllStores().catch(() => [])
    ]);

    const catSet = new Set(['All']);
    for (const p of allProducts) {
        if (p.category) catSet.add(p.category);
    }
    const categories = Array.from(catSet);

    const activeStores = (rawStores || [])
        .filter(s => (s.username || s.slug) && !String(s.username || s.slug).startsWith('_') && !String(s.username || s.slug).includes('test'))
        .map(s => ({
            slug: s.username || s.slug,
            name: s.name || s.username || s.slug,
            description: s.description || ''
        }));

    const matched = filterCatalog(allProducts, {
        store: queryStore,
        category: queryCat,
        search: querySearch
    });

    const totalPages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
    const currentPage = Math.min(requestedPage, totalPages);
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pagedProducts = matched.slice(startIdx, startIdx + PAGE_SIZE);

    const canonicalUrl = buildCanonicalUrl(baseUrl, {
        page: currentPage,
        category: queryCat,
        store: queryStore
    });

    const collectionSchema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: queryCat && queryCat !== 'All' ? `${queryCat} — GumShop.online` : 'All Handpicked Products — GumShop.online',
        url: canonicalUrl,
        numberOfItems: matched.length,
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: pagedProducts.length,
            itemListElement: pagedProducts.map((p, idx) => ({
                '@type': 'ListItem',
                position: startIdx + idx + 1,
                url: `${baseUrl}/product/${encodeURIComponent(p.id)}`,
                name: p.name || p.title
            }))
        }
    };

    return (
        <>
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(collectionSchema) }}
            />
            <ShopCatalogClient
                initialPageProducts={pagedProducts.map(toCatalogCardProduct)}
                initialCategories={categories}
                initialStores={activeStores}
                totalMatchedCount={matched.length}
                currentPage={currentPage}
                totalPages={totalPages}
                pageSize={PAGE_SIZE}
                initialCategory={queryCat}
                initialSearch={querySearch}
                initialStore={queryStore}
            />
        </>
    );
}
