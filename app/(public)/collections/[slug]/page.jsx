import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft, ChevronRight, Sparkles, ShieldCheck, Truck, HelpCircle } from 'lucide-react';
import { safeJsonLd } from '@/lib/sanitize';
import { getFastCatalogProducts } from '@/lib/db/products';
import { COLLECTIONS, getCollectionBySlug, getCollectionProducts } from '@/lib/collections';
import CollectionGridClient from '@/components/CollectionGridClient';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

const PAGE_SIZE = 48;

export async function generateMetadata({ params, searchParams }) {
    const { slug } = await params;
    const sp = await searchParams;
    const collection = getCollectionBySlug(slug);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    if (!collection) {
        return {
            title: { absolute: 'Collection Not Found | GumShop.online' },
            description: 'The requested product collection could not be found.'
        };
    }

    const page = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
    const title = page > 1 ? `${collection.shortName} — Page ${page} | GumShop` : collection.metaTitle;
    const canonical = page > 1
        ? `${baseUrl}/collections/${collection.slug}?page=${page}`
        : `${baseUrl}/collections/${collection.slug}`;

    return {
        title: { absolute: title },
        description: collection.description,
        alternates: { canonical },
        openGraph: {
            title,
            description: collection.description,
            url: canonical,
            siteName: 'GumShop.online',
            type: 'website'
        },
        twitter: {
            card: 'summary_large_image',
            title,
            description: collection.description
        }
    };
}

function pageHref(slug, page) {
    return page > 1 ? `/collections/${slug}?page=${page}` : `/collections/${slug}`;
}

export default async function CollectionSlugPage({ params, searchParams }) {
    const { slug } = await params;
    const sp = await searchParams;
    const collection = getCollectionBySlug(slug);
    if (!collection) notFound();

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';
    const allProducts = await getFastCatalogProducts().catch(() => []);
    const matched = getCollectionProducts(collection, allProducts);

    const requestedPage = Math.max(1, parseInt(sp?.page || '1', 10) || 1);
    const totalPages = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
    const currentPage = Math.min(requestedPage, totalPages);
    const startIdx = (currentPage - 1) * PAGE_SIZE;
    const pagedProducts = matched.slice(startIdx, startIdx + PAGE_SIZE);

    const canonicalUrl = `${baseUrl}${pageHref(collection.slug, currentPage)}`;

    const collectionSchema = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: collection.name,
        description: collection.description,
        url: canonicalUrl,
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: matched.length,
            itemListElement: pagedProducts.slice(0, 24).map((p, idx) => ({
                '@type': 'ListItem',
                position: startIdx + idx + 1,
                name: p.name,
                url: `${baseUrl}/product/${encodeURIComponent(p.id)}`
            }))
        }
    };

    const breadcrumbSchema = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: baseUrl },
            { '@type': 'ListItem', position: 2, name: 'Collections', item: `${baseUrl}/collections` },
            { '@type': 'ListItem', position: 3, name: collection.shortName, item: `${baseUrl}/collections/${collection.slug}` }
        ]
    };

    const faqSchema = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: (collection.faqs || []).map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: {
                '@type': 'Answer',
                text: item.a
            }
        }))
    };

    const siblingCollections = COLLECTIONS.filter(c => c.slug !== collection.slug);

    return (
        <main className="min-h-screen bg-slate-50 text-slate-900">
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(collectionSchema) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }} />
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }} />

            {/* Collection Header */}
            <section className="bg-white border-b border-slate-200">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
                    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-500 font-semibold mb-4">
                        <Link href="/" className="hover:text-brand-600 transition">Home</Link>
                        <span>/</span>
                        <Link href="/collections" className="hover:text-brand-600 transition">Collections</Link>
                        <span>/</span>
                        <span className="text-slate-900 font-bold">{collection.shortName}</span>
                    </nav>

                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                        <div>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-brand-700 text-[11px] font-extrabold uppercase tracking-wider mb-3">
                                <Sparkles size={12} className="text-brand-500" />
                                <span>{collection.badge} · {matched.length} Items</span>
                            </span>
                            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
                                {collection.headline}
                            </h1>
                            <p className="text-xs sm:text-sm text-slate-600 mt-2.5 max-w-2xl leading-relaxed">
                                {collection.description}
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-800">
                                <Truck size={13} className="text-brand-500" />
                                Free Shipping $50+
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 text-slate-800">
                                <ShieldCheck size={13} className="text-brand-500" />
                                30-Day Guarantee
                            </span>
                        </div>
                    </div>

                    {/* Cross-Collection Pills */}
                    <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1">
                            More Collections:
                        </span>
                        {siblingCollections.map((sib) => (
                            <Link
                                key={sib.slug}
                                href={`/collections/${sib.slug}`}
                                className="px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-brand-50 hover:text-brand-700 border border-slate-200 hover:border-brand-300 text-xs font-bold text-slate-700 transition"
                            >
                                {sib.shortName}
                            </Link>
                        ))}
                        <Link
                            href="/shop"
                            className="px-3.5 py-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 transition"
                        >
                            View Full Catalog →
                        </Link>
                    </div>
                </div>
            </section>

            {/* Product Grid */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
                {pagedProducts.length > 0 ? (
                    <CollectionGridClient products={pagedProducts} />
                ) : (
                    <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center max-w-lg mx-auto">
                        <h2 className="text-lg font-bold text-slate-900">No items currently in this collection</h2>
                        <Link href="/shop" className="inline-block mt-4 px-5 py-2.5 rounded-full bg-brand-500 text-white text-xs font-bold">
                            Browse All Products
                        </Link>
                    </div>
                )}

                {/* SSR Pagination */}
                {totalPages > 1 && (
                    <nav aria-label="Collection pagination" className="mt-10 flex flex-wrap items-center justify-center gap-2">
                        {currentPage > 1 && (
                            <Link
                                href={pageHref(collection.slug, currentPage - 1)}
                                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-brand-500 hover:text-brand-600 transition"
                            >
                                <ChevronLeft size={14} />
                                <span>Prev</span>
                            </Link>
                        )}
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                            <Link
                                key={pageNum}
                                href={pageHref(collection.slug, pageNum)}
                                aria-current={pageNum === currentPage ? 'page' : undefined}
                                className={`min-w-9 h-9 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center transition ${
                                    pageNum === currentPage
                                        ? 'bg-brand-500 text-white shadow-sm'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:border-brand-500 hover:text-brand-600'
                                }`}
                            >
                                {pageNum}
                            </Link>
                        ))}
                        {currentPage < totalPages && (
                            <Link
                                href={pageHref(collection.slug, currentPage + 1)}
                                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-brand-500 hover:text-brand-600 transition"
                            >
                                <span>Next</span>
                                <ChevronRight size={14} />
                            </Link>
                        )}
                    </nav>
                )}

                {/* Visible FAQ Section matching FAQPage JSON-LD */}
                {Array.isArray(collection.faqs) && collection.faqs.length > 0 && (
                    <section className="mt-14 bg-white rounded-3xl border border-slate-200 p-6 sm:p-8">
                        <h2 className="text-lg sm:text-xl font-black text-slate-900 flex items-center gap-2 mb-4">
                            <HelpCircle size={18} className="text-brand-500" />
                            <span>Frequently Asked Questions — {collection.shortName}</span>
                        </h2>
                        <div className="divide-y divide-slate-100">
                            {collection.faqs.map((faq, idx) => (
                                <details key={idx} open={idx === 0} className="py-3.5 group">
                                    <summary className="font-bold text-xs sm:text-sm text-slate-900 cursor-pointer list-none flex items-center justify-between gap-4">
                                        <span>{faq.q}</span>
                                        <span className="text-brand-500 font-black text-base group-open:rotate-45 transition-transform">+</span>
                                    </summary>
                                    <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
                                        {faq.a}
                                    </p>
                                </details>
                            ))}
                        </div>
                    </section>
                )}
            </section>
        </main>
    );
}
