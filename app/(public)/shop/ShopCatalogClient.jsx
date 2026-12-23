'use client'
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
    Search,
    Filter,
    ChevronDown,
    ArrowLeft,
    Sparkles,
    SlidersHorizontal,
    Store,
    ChevronLeft,
    ChevronRight
} from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import CartDrawer from '@/components/CartDrawer';
import WishlistDrawer from '@/components/WishlistDrawer';
import MobileBottomNav from '@/components/MobileBottomNav';

const CATEGORY_INTROS = {
    'Rifle Gel Blasters': 'Explore motorized automatic rifle gel blasters built with balanced ergonomics, high-capacity magazines, and biodegradable 7–8mm gel ammo.',
    'SMG & PDW Gel Blasters': 'Compact submachine and PDW gel blasters engineered for fast close-quarters agility, lightweight handling, and responsive rate of fire.',
    'Pistol Gel Blasters': 'Portable sidearm gel blasters with blowback options, rechargeable power, and precision handling for backyard or target sessions.',
    'Sniper Gel Blasters': 'Long-range bolt and precision gel blasters featuring tactical optics rails, extended barrels, and crisp steady aim.',
    'Dart Blasters': 'Soft-foam dart blasters built for safe indoor and outdoor play with reliable feeding and smooth spring or electric action.',
    'Water Guns': 'High-output electric and pressurized water blasters designed for summer backyard battles and poolside action.',
    'Featured Collection': 'Curated creator releases, handmade tactile collectibles, and viral flagship gear selected for quality and craftsmanship.'
};

function buildShopHref({ page = 1, category = 'All', store = '', search = '' }) {
    const params = new URLSearchParams();
    if (store) params.set('store', store);
    if (category && category !== 'All') params.set('category', category);
    if (search) params.set('search', search);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    return qs ? `/shop?${qs}` : '/shop';
}

export default function ShopCatalogClient({
    initialPageProducts = [],
    initialCategories = ['All'],
    initialStores = [],
    totalMatchedCount = 0,
    currentPage = 1,
    totalPages = 1,
    pageSize = 48,
    initialCategory = 'All',
    initialSearch = '',
    initialStore = ''
}) {
    const [fullCatalog, setFullCatalog] = useState(null);
    const [loadingFull, setLoadingFull] = useState(false);
    const fetchingRef = useRef(false);
    const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
    const [wishlistDrawerOpen, setWishlistDrawerOpen] = useState(false);

    const [selectedCategory, setSelectedCategory] = useState(initialCategory || 'All');
    const [sortBy, setSortBy] = useState('featured');
    const [searchTerm, setSearchTerm] = useState(initialSearch || '');
    const [inStockOnly, setInStockOnly] = useState(false);

    useEffect(() => {
        setSelectedCategory(initialCategory || 'All');
    }, [initialCategory]);

    useEffect(() => {
        setSearchTerm(initialSearch || '');
    }, [initialSearch]);

    const needsClientFullFetch = Boolean(
        (searchTerm && searchTerm !== initialSearch) ||
        (selectedCategory !== (initialCategory || 'All')) ||
        inStockOnly ||
        sortBy !== 'featured'
    );

    useEffect(() => {
        if (!needsClientFullFetch || fullCatalog !== null || fetchingRef.current) return;
        fetchingRef.current = true;
        setLoadingFull(true);
        fetch('/api/products?mode=all&slim=true')
            .then(r => r.ok ? r.json() : null)
            .then((d) => {
                if (Array.isArray(d?.products)) setFullCatalog(d.products);
            })
            .catch(() => {})
            .finally(() => {
                fetchingRef.current = false;
                setLoadingFull(false);
            });
    }, [needsClientFullFetch, fullCatalog]);

    const categories = useMemo(() => {
        if (fullCatalog && fullCatalog.length > 0) {
            const set = new Set(['All']);
            fullCatalog.forEach(p => { if (p.category) set.add(p.category); });
            return Array.from(set);
        }
        return initialCategories;
    }, [fullCatalog, initialCategories]);

    const isClientFiltered = needsClientFullFetch && Array.isArray(fullCatalog);

    const displayedProducts = useMemo(() => {
        if (!isClientFiltered) {
            return initialPageProducts;
        }
        let list = [...fullCatalog];
        if (initialStore) {
            const cleanTarget = initialStore.toLowerCase().replace(/^store_/, '');
            list = list.filter(p => (p.storeSlug || p.storeId || '').toLowerCase().replace(/^store_/, '') === cleanTarget);
        }
        if (searchTerm.trim()) {
            const q = searchTerm.toLowerCase().trim();
            list = list.filter(p =>
                (p.name && p.name.toLowerCase().includes(q)) ||
                (p.description && p.description.toLowerCase().includes(q)) ||
                (p.category && p.category.toLowerCase().includes(q)) ||
                (p.storeName && p.storeName.toLowerCase().includes(q))
            );
        }
        if (selectedCategory !== 'All') {
            list = list.filter(p => p.category === selectedCategory);
        }
        if (inStockOnly) {
            list = list.filter(p => p.inStock !== false);
        }
        if (sortBy === 'price-low') {
            list.sort((a, b) => parseFloat(a.price || 0) - parseFloat(b.price || 0));
        } else if (sortBy === 'price-high') {
            list.sort((a, b) => parseFloat(b.price || 0) - parseFloat(a.price || 0));
        } else if (sortBy === 'rating') {
            list.sort((a, b) => (b.rating || 5) - (a.rating || 5));
        } else if (sortBy === 'discount') {
            list.sort((a, b) => ((b.compareAtPrice || b.price) - b.price) - ((a.compareAtPrice || a.price) - a.price));
        }
        return list;
    }, [isClientFiltered, initialPageProducts, fullCatalog, initialStore, searchTerm, selectedCategory, inStockOnly, sortBy]);

    const activeStoreObj = useMemo(() => {
        if (!initialStore) return null;
        const clean = initialStore.toLowerCase().replace(/^store_/, '');
        return initialStores.find(s => (s.slug || '').toLowerCase() === clean) || null;
    }, [initialStore, initialStores]);

    const headingTitle = activeStoreObj
        ? `${activeStoreObj.name} — Full Catalog`
        : (selectedCategory !== 'All' ? `${selectedCategory} Collection` : 'All Handpicked Products');

    const introCopy = activeStoreObj?.description
        || CATEGORY_INTROS[selectedCategory]
        || 'Explore viral gear, gel blasters, handmade clay collectibles, and creator essentials. Direct pricing with fast US (3–7d) & tracked worldwide shipping (free $50+).';

    const totalItemsDisplay = isClientFiltered ? displayedProducts.length : totalMatchedCount;

    return (
        <div className="min-h-screen bg-slate-50 text-slate-800 antialiased pb-24">
            {/* Breadcrumbs */}
            <div className="bg-white border-b border-slate-200/80 py-4 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                        <Link href="/" className="hover:text-brand-500 transition flex items-center gap-1">
                            <ArrowLeft size={14} />
                            <span>Home</span>
                        </Link>
                        <span>/</span>
                        <Link href="/shop" className="text-slate-900 font-bold hover:text-brand-500 transition">Catalog</Link>
                        {selectedCategory !== 'All' && (
                            <>
                                <span>/</span>
                                <span className="text-brand-500 font-bold">{selectedCategory}</span>
                            </>
                        )}
                        {currentPage > 1 && !isClientFiltered && (
                            <>
                                <span>/</span>
                                <span className="text-slate-500">Page {currentPage}</span>
                            </>
                        )}
                    </div>

                    <div className="text-xs font-bold text-slate-500">
                        <span>{totalItemsDisplay} items available</span>
                    </div>
                </div>
            </div>

            {/* Catalog Header Hero */}
            <div className="bg-slate-950 text-white py-10 px-4 sm:px-6 lg:px-8 border-b border-slate-900">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/10 border border-brand-500/30 text-brand-400 text-xs font-bold uppercase tracking-wider mb-3">
                            <Sparkles size={13} />
                            <span>Official Catalog</span>
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                            {headingTitle}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 mt-1.5 max-w-2xl leading-relaxed">
                            {introCopy}
                        </p>

                        {/* Storefronts Quick Crawl Strip */}
                        {initialStores.length > 0 && (
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1 mr-1">
                                    <Store size={12} />
                                    Stores:
                                </span>
                                <Link
                                    href="/shop"
                                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                                        !initialStore ? 'bg-brand-500 text-white' : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-brand-500/60'
                                    }`}
                                >
                                    All Shops
                                </Link>
                                {initialStores.map(st => (
                                    <Link
                                        key={st.slug}
                                        href={`/shop/${encodeURIComponent(st.slug)}`}
                                        className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                                            initialStore === st.slug
                                                ? 'bg-brand-500 text-white'
                                                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-brand-500/60 hover:text-white'
                                        }`}
                                    >
                                        {st.name}
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Fast Search Input */}
                    <div className="w-full md:w-80">
                        <div className="relative">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                placeholder="Search products, brands, tags..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-800 rounded-2xl text-xs font-medium text-white placeholder-slate-500 outline-none focus:border-brand-500 transition"
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white text-xs font-bold"
                                >
                                    ✕
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Categories Navigation Pills (Crawlable Links) */}
            <div className="bg-white border-b border-slate-200/80 sticky top-16 z-30 shadow-xs">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                        {categories.map((cat) => {
                            const isSelected = selectedCategory === cat;
                            return (
                                <Link
                                    key={cat}
                                    href={buildShopHref({ page: 1, category: cat, store: initialStore, search: '' })}
                                    onClick={(e) => {
                                        if (fullCatalog) {
                                            e.preventDefault();
                                            setSelectedCategory(cat);
                                        }
                                    }}
                                    className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                                        isSelected
                                            ? 'bg-slate-900 text-white shadow-sm'
                                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    }`}
                                >
                                    {cat}
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Main Product Catalog Section */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
                {/* Control Bar */}
                <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs mb-8 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <SlidersHorizontal size={16} className="text-slate-500" />
                        <span className="text-xs font-bold text-slate-800">
                            {isClientFiltered
                                ? `Showing ${displayedProducts.length} Results`
                                : `Showing ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, totalMatchedCount)} of ${totalMatchedCount} Products`}
                        </span>
                        {(selectedCategory !== 'All' || searchTerm || inStockOnly) && (
                            <Link
                                href="/shop"
                                onClick={() => { setSelectedCategory('All'); setSearchTerm(''); setInStockOnly(false); }}
                                className="text-[11px] font-bold text-rose-600 hover:text-rose-700 underline ml-2"
                            >
                                Clear filters
                            </Link>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200 transition">
                            <input
                                type="checkbox"
                                checked={inStockOnly}
                                onChange={(e) => setInStockOnly(e.target.checked)}
                                className="rounded text-brand-500 focus:ring-brand-500"
                            />
                            <span>In Stock Only</span>
                        </label>

                        <div className="relative">
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-3.5 py-1.5 pr-8 text-xs font-bold text-slate-700 outline-none focus:border-brand-500 cursor-pointer transition"
                            >
                                <option value="featured">Sort: Featured</option>
                                <option value="price-low">Price: Low to High</option>
                                <option value="price-high">Price: High to Low</option>
                                <option value="rating">Top Rated (5★)</option>
                                <option value="discount">Biggest Discount</option>
                            </select>
                            <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        </div>
                    </div>
                </div>

                {/* Product Grid */}
                {loadingFull ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                        {Array(8).fill(0).map((_, i) => (
                            <div key={i} className="bg-white rounded-3xl p-4 border border-slate-200/80 animate-pulse space-y-4">
                                <div className="aspect-square bg-slate-100 rounded-2xl" />
                                <div className="h-4 bg-slate-100 rounded w-2/3" />
                                <div className="h-4 bg-slate-100 rounded w-1/3" />
                            </div>
                        ))}
                    </div>
                ) : displayedProducts.length === 0 ? (
                    <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center max-w-lg mx-auto">
                        <div className="size-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mx-auto mb-4">
                            <Filter size={28} />
                        </div>
                        <h3 className="text-lg font-bold text-slate-900">No products match your criteria</h3>
                        <p className="text-xs text-slate-500 mt-1">
                            Try resetting your search query or choosing another category.
                        </p>
                        <Link
                            href="/shop"
                            onClick={() => { setSelectedCategory('All'); setSearchTerm(''); setInStockOnly(false); }}
                            className="inline-block mt-5 px-6 py-2.5 rounded-full bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition"
                        >
                            Reset All Filters
                        </Link>
                    </div>
                ) : (
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                            {displayedProducts.map((product, idx) => (
                                <ProductCard
                                    key={product.id || idx}
                                    product={product}
                                    showShopName={true}
                                    cardIndex={idx}
                                    onOpenCart={() => setCartDrawerOpen(true)}
                                />
                            ))}
                        </div>

                        {/* Crawlable SSR Pagination Bar */}
                        {!isClientFiltered && totalPages > 1 && (
                            <nav aria-label="Catalog pagination" className="mt-12 flex flex-wrap items-center justify-center gap-2">
                                {currentPage > 1 && (
                                    <Link
                                        href={buildShopHref({ page: currentPage - 1, category: selectedCategory, store: initialStore, search: initialSearch })}
                                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-brand-500 hover:text-brand-600 transition"
                                    >
                                        <ChevronLeft size={14} />
                                        <span>Prev</span>
                                    </Link>
                                )}

                                {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => (
                                    <Link
                                        key={pageNum}
                                        href={buildShopHref({ page: pageNum, category: selectedCategory, store: initialStore, search: initialSearch })}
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
                                        href={buildShopHref({ page: currentPage + 1, category: selectedCategory, store: initialStore, search: initialSearch })}
                                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-brand-500 hover:text-brand-600 transition"
                                    >
                                        <span>Next</span>
                                        <ChevronRight size={14} />
                                    </Link>
                                )}
                            </nav>
                        )}
                    </>
                )}
            </main>

            <CartDrawer isOpen={cartDrawerOpen} onClose={() => setCartDrawerOpen(false)} />
            <WishlistDrawer isOpen={wishlistDrawerOpen} onClose={() => setWishlistDrawerOpen(false)} onOpenCart={() => setCartDrawerOpen(true)} />
            <MobileBottomNav
                onOpenCart={() => setCartDrawerOpen(true)}
                onOpenWishlist={() => setWishlistDrawerOpen(true)}
                onFocusSearch={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            />
        </div>
    );
}
