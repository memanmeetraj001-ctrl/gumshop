import Link from 'next/link';
import { ArrowRight, Sparkles, Truck } from 'lucide-react';
import { safeJsonLd } from '@/lib/sanitize';
import { getFastCatalogProducts } from '@/lib/db/products';
import { COLLECTIONS, getCollectionProducts } from '@/lib/collections';
import { optimizeThumbnailUrl } from '@/lib/imageUtils';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

export async function generateMetadata() {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const title = 'Curated Product Collections — Blasters, Squishies & Viral Gifts | GumShop';
    const description =
        'Explore curated GumShop collections: electric gel blasters, handmade DIY squishy toys, viral TikTok gifts under $50 (HauntDrone™ & HugTap™), and free shipping deals $50+.';
    const canonical = `${baseUrl}/collections`;

    return {
        title: { absolute: title },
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

export default async function CollectionsIndexPage() {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const allProducts = await getFastCatalogProducts().catch(() => []);

    const enriched = COLLECTIONS.map((col) => {
        const items = getCollectionProducts(col, allProducts);
        const previews = items
            .map(p => p.image || (Array.isArray(p.images) && p.images[0]) || '')
            .filter(Boolean)
            .slice(0, 4)
            .map(u => optimizeThumbnailUrl(u, 400));

        return {
            ...col,
            count: items.length,
            previews
        };
    });

    const collectionIndexSchema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'GumShop Curated Collections',
        url: `${baseUrl}/collections`,
        mainEntity: {
            '@type': 'ItemList',
            itemListElement: enriched.map((col, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: col.name,
                url: `${baseUrl}/collections/${col.slug}`
            }))
        }
    };

    const breadcrumbSchema = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
            { '@type': 'ListItem', position: 2, name: 'Collections', item: `${baseUrl}/collections` }
        ]
    };

    return (
        <main className="min-h-screen bg-slate-50 text-slate-900">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(collectionIndexSchema) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }} />

            <section className="bg-white border-b border-slate-200">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-xs font-extrabold uppercase tracking-wider mb-4">
                        <Sparkles size={13} className="text-brand-500" />
                        <span>Curated Storefront Hubs</span>
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-900">
                        Shop GumShop Collections
                    </h1>
                    <p className="text-sm sm:text-base text-slate-600 mt-3 max-w-2xl leading-relaxed">
                        Browse handpicked collections across our verified creator storefronts — tracked US (3–7d) &amp; worldwide delivery, 30-day buyer protection, and instant encrypted checkout.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-bold text-slate-600">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100">
                            <Truck size={14} className="text-brand-500" />
                            Free US &amp; Worldwide Shipping $50+
                        </span>
                        <span className="px-3 py-1.5 rounded-xl bg-brand-yellow/30 text-slate-950 font-extrabold">
                            Code SAVE20 = 20% OFF · Share any item for SAVE25 (25% OFF)
                        </span>
                    </div>
                </div>
            </section>

            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {enriched.map((col) => (
                        <Link
                            key={col.slug}
                            href={`/collections/${col.slug}`}
                            className="group bg-white rounded-3xl border border-slate-200 hover:border-brand-400 hover:shadow-xl transition-all p-6 flex flex-col justify-between gap-5"
                        >
                            <div>
                                <div className="flex items-center justify-between gap-2 mb-3">
                                    <span className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                                        {col.badge}
                                    </span>
                                    <span className="text-xs font-black text-slate-500">
                                        {col.count} Products
                                    </span>
                                </div>

                                <h2 className="text-xl font-black text-slate-900 group-hover:text-brand-600 transition-colors">
                                    {col.name}
                                </h2>
                                <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                                    {col.description}
                                </p>
                            </div>

                            {col.previews.length > 0 && (
                                <div className="grid grid-cols-4 gap-2.5">
                                    {col.previews.map((img, i) => (
                                        <div key={i} className="aspect-square rounded-2xl bg-slate-50 border border-slate-100 p-2 flex items-center justify-center overflow-hidden">
                                            <img
                                                src={img}
                                                alt={`${col.shortName} preview ${i + 1}`}
                                                width={180}
                                                height={180}
                                                loading="lazy"
                                                className="max-h-full max-w-full object-contain group-hover:scale-105 transition-transform duration-300"
                                            />
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-extrabold text-brand-600">
                                <span>Explore {col.shortName}</span>
                                <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" />
                            </div>
                        </Link>
                    ))}
                </div>
            </section>
        </main>
    );
}
