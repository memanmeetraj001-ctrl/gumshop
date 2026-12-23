'use client'
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
    Zap, 
    Sparkles, 
    ArrowRight, 
    ShieldCheck, 
    ChevronDown, 
    ShoppingBag, 
    CheckCircle2, 
    Layers, 
    Filter,
    Store,
    ExternalLink
} from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import MobileBottomNav from '@/components/MobileBottomNav';

const CartDrawer = dynamic(() => import('@/components/CartDrawer'), { ssr: false });
const WishlistDrawer = dynamic(() => import('@/components/WishlistDrawer'), { ssr: false });
const LiveSalesToaster = dynamic(() => import('@/components/LiveSalesToaster'), { ssr: false });
const ExitIntentModal = dynamic(() => import('@/components/ExitIntentModal'), { ssr: false });
import { getAllProducts, getProductsByStore } from '@/lib/firebaseDb';
import { getActiveStoreSync, getHomepageStoreSync, getHomepageStoreSlug, getHomepageSelectedStores, getHomepageMode } from '@/lib/activeStore';
import { useDispatch, useSelector } from 'react-redux';
import { fetchProducts } from '@/lib/features/product/productSlice';

const PRIMARY_FALLBACK_STORE = {
    id: 'store_rubber-couch-toys-official-store',
    name: 'Rubber Couch Toys Official Store',
    slug: 'rubber-couch-toys-official-store',
    username: 'rubber-couch-toys-official-store',
    description: 'We Sell Gel Ball Launcher (Toy Guns) which is a superior alternative to Airsoft.',
    theme: 'viral_lander',
    themeColor: '#18181B',
    logo: 'https://theluckylk.com/cdn/shop/files/30kb.webp?crop=center&height=32&v=1792057646&width=32',
    avatar: 'https://theluckylk.com/cdn/shop/files/30kb.webp?crop=center&height=32&v=1792057646&width=32',
    banner: 'https://theluckylk.com/cdn/shop/files/bannder_desk.webp?v=1787998207&width=1672',
    banners: [
        'https://theluckylk.com/cdn/shop/files/bannder_desk.webp?v=1787998207&width=1672',
        'https://theluckylk.com/cdn/shop/files/LKCJ_banner_desktop_2560x1440_orange_tip.webp?v=1787921834&width=2560'
    ],
    status: 'active',
    is_homepage: true,
    isHomepage: true,
    productsCount: 174
};

export default function HomeClient({ initialStore = null, initialMode = 'all', initialProducts = [] }) {
    const dispatch = useDispatch();
    const reduxProducts = useSelector(state => state.product.list);

    const [homepageMode, setHomepageModeState] = useState(initialMode || 'all');
    const [activeStore, setActiveStore] = useState(initialStore || PRIMARY_FALLBACK_STORE);
    const [products, setProducts] = useState(Array.isArray(initialProducts) ? initialProducts : []);

    const [loading, setLoading] = useState(false);
    const [viewMode, setViewMode] = useState('by-store'); // 'by-store' | 'combined'
    const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
    const [wishlistDrawerOpen, setWishlistDrawerOpen] = useState(false);
    const [visibleCount, setVisibleCount] = useState(24);
    const [expandedShelves, setExpandedShelves] = useState({});

    // Filters state
    const [selectedStore, setSelectedStore] = useState('All');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [sortBy, setSortBy] = useState('featured');
    const [searchTerm, setSearchTerm] = useState('');
    const [inStockOnly, setInStockOnly] = useState(false);

    const catalogRef = useRef(null);

    // Fetch homepage store & isolated products
    useEffect(() => {
        const loadStoreAndCatalog = async () => {
            try {
                let mode = getHomepageMode();

                // Fast path for 99.9% of visits: If SSR already provided store & catalog matching current mode, skip network fetch!
                if (initialStore && Array.isArray(initialProducts) && initialProducts.length > 0 && mode === (initialMode || 'all')) {
                    setHomepageModeState(mode);
                    setActiveStore(initialStore);
                    setProducts(initialProducts);
                    setLoading(false);
                    return;
                }

                // 1. Resolve designated homepage store & mode directly from server (Highest priority)
                let store = null;
                let targetSlug = null;
                let selectedStores = [];
                let resolvedProducts = null;

                try {
                    const hpRes = await fetch('/api/store/homepage', { cache: 'no-store' });
                    if (hpRes.ok) {
                        const hpData = await hpRes.json();
                        if (hpData.homepageMode) mode = hpData.homepageMode;
                        if (hpData.homepageStore) store = hpData.homepageStore;
                        if (hpData.homepageSlug) targetSlug = hpData.homepageSlug;
                        if (Array.isArray(hpData.selectedStores)) selectedStores = hpData.selectedStores;
                        if (Array.isArray(hpData.products) && hpData.products.length > 0) {
                            resolvedProducts = hpData.products;
                        }
                    }
                } catch {}

                if (selectedStores.length === 0) {
                    selectedStores = getHomepageSelectedStores();
                }

                setHomepageModeState(mode);

                // 1. If in All Shops Marketplace Mode
                if (mode === 'all') {
                    setActiveStore({
                        name: 'All Shops Marketplace',
                        username: 'marketplace',
                        isMarketplace: true,
                        description: 'Browse verified top-selling products across our creator fleet.'
                    });
                    if (Array.isArray(resolvedProducts) && resolvedProducts.length > 0) {
                        setProducts(resolvedProducts);
                        try {
                            localStorage.setItem('gumshop_homepage_prods_all', JSON.stringify(resolvedProducts));
                        } catch {}
                        return;
                    }
                    try {
                        const allProdsRes = await fetch('/api/products?mode=all', { cache: 'no-store' });
                        if (allProdsRes.ok) {
                            const pData = await allProdsRes.json();
                            if (pData.success && Array.isArray(pData.products) && pData.products.length > 0) {
                                setProducts(pData.products);
                                try {
                                    localStorage.setItem('gumshop_homepage_prods_all', JSON.stringify(pData.products));
                                } catch {}
                                return;
                            }
                        }
                    } catch {}
                    return;
                }

                // 2. If in Custom Multi-Store Selection Mode
                if (mode === 'custom') {
                    setActiveStore({
                        name: 'Combined Stores Showcase',
                        username: 'showcase',
                        isMarketplace: true,
                        description: 'Explore featured products across our selected creator stores with direct merchant checkout.'
                    });
                    if (Array.isArray(resolvedProducts) && resolvedProducts.length > 0) {
                        setProducts(resolvedProducts);
                        try {
                            localStorage.setItem('gumshop_homepage_prods_custom', JSON.stringify(resolvedProducts));
                        } catch {}
                        return;
                    }
                    try {
                        const storesParam = selectedStores.length > 0 ? `&stores=${encodeURIComponent(selectedStores.join(','))}` : '';
                        const customProdsRes = await fetch(`/api/products?mode=custom${storesParam}`, { cache: 'no-store' });
                        if (customProdsRes.ok) {
                            const pData = await customProdsRes.json();
                            if (pData.success && Array.isArray(pData.products)) {
                                setProducts(pData.products);
                                try {
                                    localStorage.setItem('gumshop_homepage_prods_custom', JSON.stringify(pData.products));
                                } catch {}
                                return;
                            }
                        }
                    } catch {}
                    return;
                }

                // 3. Single Store Mode
                if (!store) {
                    store = getHomepageStoreSync();
                    targetSlug = targetSlug || getHomepageStoreSlug();
                }

                // If targetSlug exists but store object not hydrated yet, resolve via direct API
                if (!store && targetSlug) {
                    try {
                        const sRes = await fetch(`/api/store/data?slug=${encodeURIComponent(targetSlug)}`, { cache: 'no-store' });
                        if (sRes.ok) {
                            const sData = await sRes.json();
                            if (sData.success && sData.store) {
                                store = sData.store;
                                if (Array.isArray(sData.products) && sData.products.length > 0) {
                                    resolvedProducts = sData.products;
                                }
                            }
                        }
                    } catch {}
                }

                // 3. Fallback to active store if no homepage is explicitly chosen
                if (!store) {
                    store = getActiveStoreSync();
                }

                // 4. Fallback to active store from activeStore helper
                if (!store) {
                    const { getAllLocalStores } = await import('@/lib/activeStore');
                    const localStores = getAllLocalStores();
                    if (localStores && localStores.length > 0) {
                        store = localStores[0];
                    }
                }

                // 5. Authoritative primary fallback store
                if (!store) {
                    store = PRIMARY_FALLBACK_STORE;
                }

                if (store) {
                    setActiveStore(store);
                    const prods = (Array.isArray(resolvedProducts) && resolvedProducts.length > 0)
                        ? resolvedProducts
                        : (Array.isArray(store.products) && store.products.length > 0
                            ? store.products
                            : await getProductsByStore(store.id || store.username));
                    if (prods && prods.length > 0) {
                        setProducts(prods);
                        try {
                            localStorage.setItem('gumshop_homepage_prods_single', JSON.stringify(prods));
                        } catch {}
                    } else {
                        // Store catalog is clean and empty (0 products)
                        setProducts([]);
                    }
                } else {
                    // No stores registered or database reset to zero - keep catalog clean at 0 products
                    setActiveStore(null);
                    setProducts([]);
                }
            } catch (err) {
                console.warn('Error loading storefront catalog:', err);
            } finally {
                setLoading(false);
            }
        };

        loadStoreAndCatalog();

        if (typeof window !== 'undefined') {
            window.addEventListener('homepage_store_changed', loadStoreAndCatalog);
            window.addEventListener('homepage_mode_changed', loadStoreAndCatalog);
            window.addEventListener('homepage_stores_changed', loadStoreAndCatalog);
            window.addEventListener('active_store_changed', loadStoreAndCatalog);
        }

        return () => {
            if (typeof window !== 'undefined') {
                window.removeEventListener('homepage_store_changed', loadStoreAndCatalog);
                window.removeEventListener('homepage_mode_changed', loadStoreAndCatalog);
                window.removeEventListener('homepage_stores_changed', loadStoreAndCatalog);
                window.removeEventListener('active_store_changed', loadStoreAndCatalog);
            }
        };
    }, [dispatch]);

    // Extract dynamic unique categories
    const categories = useMemo(() => {
        const set = new Set(['All']);
        (Array.isArray(products) ? products : []).forEach(p => {
            if (p && p.category) set.add(p.category);
        });
        return Array.from(set);
    }, [products]);

    const isMultiStore = homepageMode === 'all' || homepageMode === 'custom';

    // Extract dynamic unique shops (for Multi-Store Modes)
    const shopsList = useMemo(() => {
        if (!isMultiStore) return [];
        const map = new Map();
        (Array.isArray(products) ? products : []).forEach(p => {
            if (!p) return;
            const slug = p.storeSlug || (p.storeId ? String(p.storeId).replace(/^store_/, '') : '');
            const name = p.storeName || slug;
            if (slug && !map.has(slug)) {
                map.set(slug, { slug, name });
            }
        });
        return Array.from(map.values());
    }, [isMultiStore, products]);

    // Filter and sort products
    const filteredProducts = useMemo(() => {
        let list = [...products];

        // Store Filter (in Multi-Store modes)
        if (isMultiStore && selectedStore !== 'All') {
            list = list.filter(p => (p.storeSlug === selectedStore) || (p.storeId && (p.storeId === selectedStore || p.storeId === `store_${selectedStore}`)));
        }

        // Search Filter
        if (searchTerm.trim()) {
            const query = searchTerm.toLowerCase().trim();
            list = list.filter(p => 
                (p.name && p.name.toLowerCase().includes(query)) ||
                (p.description && p.description.toLowerCase().includes(query)) ||
                (p.category && p.category.toLowerCase().includes(query)) ||
                (p.storeName && p.storeName.toLowerCase().includes(query))
            );
        }

        // Category Filter
        if (selectedCategory !== 'All') {
            list = list.filter(p => p.category === selectedCategory);
        }

        // Stock Filter
        if (inStockOnly) {
            list = list.filter(p => p.inStock !== false);
        }

        // Sorting
        if (sortBy === 'price-low') {
            list.sort((a, b) => parseFloat(a.price || 0) - parseFloat(b.price || 0));
        } else if (sortBy === 'price-high') {
            list.sort((a, b) => parseFloat(b.price || 0) - parseFloat(a.price || 0));
        } else if (sortBy === 'discount') {
            list.sort((a, b) => {
                const discA = (a.compareAtPrice || a.price) - a.price;
                const discB = (b.compareAtPrice || b.price) - b.price;
                return discB - discA;
            });
        }

        return list;
    }, [products, isMultiStore, selectedStore, searchTerm, selectedCategory, inStockOnly, sortBy]);

    const displayedProducts = useMemo(() => {
        return filteredProducts.slice(0, visibleCount);
    }, [filteredProducts, visibleCount]);

    // Group filtered products by store for Grouped Store Showcases
    const groupedStores = useMemo(() => {
        if (!isMultiStore) return [];
        const map = new Map();
        filteredProducts.forEach(p => {
            const slug = p.storeSlug || p.storeId?.replace(/^store_/, '') || 'store';
            if (!map.has(slug)) {
                map.set(slug, {
                    slug,
                    name: p.storeName || slug,
                    avatar: p.storeAvatar || null,
                    description: p.storeDescription || '',
                    themeColor: p.storeTheme || null,
                    products: []
                });
            } else {
                const g = map.get(slug);
                if (!g.avatar && p.storeAvatar) g.avatar = p.storeAvatar;
                if (!g.description && p.storeDescription) g.description = p.storeDescription;
            }
            map.get(slug).products.push(p);
        });
        return Array.from(map.values());
    }, [isMultiStore, filteredProducts]);

    // Discounted deals subset
    const discountedDeals = useMemo(() => {
        return products.filter(p => (p.compareAtPrice && p.compareAtPrice > p.price)).slice(0, 4);
    }, [products]);

    const scrollToCatalog = () => {
        if (catalogRef.current) {
            catalogRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    };

    const storeTitle = activeStore?.name || 'GumShop Online';
    const storeDescription = activeStore?.description || 'Independent curated digital commerce storefront. Direct merchant pricing and secure checkout powered by Gumroad.';

    if (!loading && !activeStore) {
        return (
            <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 text-center antialiased">
                <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 shadow-sm space-y-4">
                    <div className="size-16 rounded-3xl bg-slate-100 text-slate-400 border border-slate-200 flex items-center justify-center mx-auto shadow-xs">
                        <Store size={28} />
                    </div>
                    <h1 className="text-xl font-black text-slate-900">No Store Configured</h1>
                    <p className="text-xs text-slate-500 leading-relaxed">
                        There is currently no active storefront designated for the homepage. Visit your Merchant Dashboard to create a store or set a store as your homepage.
                    </p>
                    <div className="pt-2">
                        <Link
                            href="/dashboard"
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white font-extrabold text-xs shadow-md shadow-brand-500/20 transition"
                        >
                            <span>Open Dashboard</span>
                            <ArrowRight size={14} />
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 text-slate-800 antialiased pb-16 sm:pb-0">

            {/* 1. Hero Section */}
            <section className="relative overflow-hidden bg-gradient-to-br from-brand-50 via-white to-yellow-50 text-slate-900 pt-10 pb-16 sm:pt-14 sm:pb-20 border-b border-brand-200/70">
                {/* Background glow effects */}
                <div className="absolute top-0 left-1/4 size-96 bg-brand-300/20 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute bottom-0 right-1/4 size-96 bg-brand-yellow/25 rounded-full blur-3xl pointer-events-none" />

                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                    <div className="text-center max-w-3xl mx-auto">
                        
                        {/* Pill Badge */}
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-100 border border-brand-300 text-brand-700 text-xs font-bold uppercase tracking-wider mb-6">
                            <Sparkles size={14} className="text-brand-500" />
                            <span>
                                {homepageMode === 'all' 
                                    ? 'Official Super Store · All Shops & Creators' 
                                    : homepageMode === 'custom'
                                    ? 'Official Super Store · Featured Collection'
                                    : 'Official Super Store · Trending Deals & Gear'}
                            </span>
                        </div>

                        {/* Bold Main Headline */}
                        <h1 className="text-4xl sm:text-6xl font-black tracking-tight text-slate-950 leading-tight sm:leading-none">
                            The Official <br />
                            <span className="text-brand-500">
                                Gumshop Super Store
                            </span>
                        </h1>

                        {/* Subheadline */}
                        <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed font-normal max-w-2xl mx-auto">
                            Discover curated viral gear, blasters, tech gadgets, and lifestyle essentials at direct merchant prices. Enjoy tracked worldwide shipping, 30-day buyer protection, and instant encrypted checkout powered by Gumroad.
                        </p>

                        {/* Live Store Highlights Pills */}
                        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs font-bold">
                            {products.length > 0 && (
                                <span className="px-3 py-1 rounded-full bg-white border border-brand-200 text-brand-600 shadow-xs">
                                    {products.length}+ Curated Products
                                </span>
                            )}
                            <span className="px-3 py-1 rounded-full bg-yellow-100 border border-yellow-300 text-slate-900 shadow-xs">
                                Code SAVE20 · 20% Off
                            </span>
                            <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 shadow-xs">
                                Fast Tracked Worldwide Delivery
                            </span>
                            <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 shadow-xs">
                                30-Day Money-Back Guarantee
                            </span>
                        </div>

                        {/* Hero CTAs */}
                        <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                            <button
                                onClick={scrollToCatalog}
                                className="px-8 py-4 rounded-2xl bg-brand-500 hover:bg-brand-600 active:scale-98 text-white font-black text-sm shadow-xl shadow-brand-500/25 flex items-center gap-2 transition cursor-pointer"
                            >
                                <span>Browse Catalog</span>
                                <ArrowRight size={16} />
                            </button>
                            {activeStore?.username && !activeStore?.isMarketplace && (
                                <Link
                                    href={`/creator/${activeStore.username}`}
                                    className="px-6 py-4 rounded-2xl bg-white hover:bg-brand-50 border border-brand-200 text-slate-800 hover:text-brand-700 font-bold text-sm flex items-center gap-2 transition shadow-xs"
                                >
                                    <span>📱 Stan Store / Bio Link</span>
                                </Link>
                            )}
                        </div>

                        {/* Hero Trust Badges Strip (Honest & Factual) */}
                        <div className="mt-12 pt-8 border-t border-brand-200/70 grid grid-cols-2 md:grid-cols-4 gap-4 text-xs font-semibold text-slate-600">
                            <div className="flex items-center justify-center gap-2">
                                <ShieldCheck size={16} className="text-brand-500" />
                                <span>Encrypted Gumroad Checkout</span>
                            </div>
                            <div className="flex items-center justify-center gap-2">
                                <Zap size={16} className="text-brand-500" />
                                <span>Direct Merchant Pricing</span>
                            </div>
                            <div className="flex items-center justify-center gap-2">
                                <ShoppingBag size={16} className="text-brand-500" />
                                <span>Curated Quality Items</span>
                            </div>
                            <div className="flex items-center justify-center gap-2">
                                <CheckCircle2 size={16} className="text-brand-500" />
                                <span>Verified Storefront</span>
                            </div>
                        </div>

                    </div>
                </div>
            </section>

            {/* 2. Visual Category & Store Filter Bar */}
            {(categories.length > 1 || (isMultiStore && shopsList.length > 1)) && (
                <section className="bg-white border-b border-slate-200/80 py-5">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
                        {/* Store Filter Pills (Multi-Store Mode) */}
                        {isMultiStore && shopsList.length > 1 && (
                            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1 shrink-0">
                                    <Store size={12} /> Stores:
                                </span>
                                <button
                                    onClick={() => setSelectedStore('All')}
                                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                                        selectedStore === 'All'
                                            ? 'bg-brand-500 text-white shadow-xs'
                                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    }`}
                                >
                                    All Stores ({products.length})
                                </button>
                                {shopsList.map(s => (
                                    <button
                                        key={s.slug}
                                        onClick={() => setSelectedStore(s.slug)}
                                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
                                            selectedStore === s.slug
                                                ? 'bg-brand-500 text-white shadow-xs'
                                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                        }`}
                                    >
                                        {s.name}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Category Filter Pills */}
                        {categories.length > 1 && (
                            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                                {categories.map((cat) => {
                                    const isSelected = selectedCategory === cat;
                                    return (
                                        <button
                                            key={cat}
                                            onClick={() => setSelectedCategory(cat)}
                                            className={`px-5 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                                                isSelected 
                                                    ? 'bg-brand-500 text-white shadow-md shadow-brand-500/20 scale-102' 
                                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                            }`}
                                        >
                                            {cat}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>
            )}

            {/* 3. Featured Deals Strip */}
            <div id="special-deals" className="scroll-mt-24" />
            {discountedDeals.length > 0 && (
                <section className="py-12 bg-brand-50/50 border-b border-brand-200/70">
                    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-brand-600 font-extrabold text-xs uppercase tracking-wider">
                                    <Sparkles size={14} className="text-brand-500" />
                                    <span>Special Pricing</span>
                                </div>
                                <h2 className="text-2xl sm:text-3xl font-black text-brand-500 mt-1">
                                    Featured Discounted Items
                                </h2>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                            {discountedDeals.map(product => (
                                <ProductCard 
                                    key={product.id} 
                                    product={product} 
                                    onOpenCart={() => setCartDrawerOpen(true)}
                                    showShopName={isMultiStore}
                                />
                            ))}
                        </div>
                    </div>
                </section>
            )}

            {/* 4. Main Product Catalog & Faceted Filters */}
            <section ref={catalogRef} id="catalog" className="py-12 sm:py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

                    {/* Filter & Sorting Header Bar */}
                    <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <h2 className="inline-block border-2 border-brand-500 px-4 py-1 text-lg sm:text-xl font-black uppercase tracking-wider text-brand-500 bg-white">
                                Featured Catalog
                            </h2>
                            <span className="px-2.5 py-0.5 rounded-full bg-brand-50 border border-brand-200 text-brand-600 font-extrabold text-xs">
                                {filteredProducts.length} items
                            </span>
                        </div>

                        {/* Controls */}
                        <div className="flex flex-wrap items-center gap-3">
                            {/* View Mode Switcher (Grouped Shelves vs Combined Grid) for Multi-Store */}
                            {isMultiStore && (
                                <div className="flex items-center p-1 bg-slate-100 rounded-2xl border border-slate-200">
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('by-store')}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                                            viewMode === 'by-store'
                                                ? 'bg-brand-500 text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                        title="Group products into store shelves"
                                    >
                                        <Store size={13} />
                                        <span>Store Shelves</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('combined')}
                                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                                            viewMode === 'combined'
                                                ? 'bg-slate-900 text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                        title="View all products in a combined grid"
                                    >
                                        <Layers size={13} />
                                        <span>Combined Grid</span>
                                    </button>
                                </div>
                            )}

                            {/* Stock Toggle */}
                            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 px-3 py-2 rounded-xl border border-slate-200 transition">
                                <input 
                                    type="checkbox"
                                    checked={inStockOnly}
                                    onChange={(e) => setInStockOnly(e.target.checked)}
                                    className="rounded text-brand-500 focus:ring-brand-500"
                                />
                                <span>In Stock Only</span>
                            </label>

                            {/* Sort Selector */}
                            <div className="relative">
                                <select
                                    value={sortBy}
                                    onChange={(e) => setSortBy(e.target.value)}
                                    className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl px-4 py-2 pr-8 text-xs font-bold text-slate-700 outline-none focus:border-brand-500 cursor-pointer transition"
                                >
                                    <option value="featured">Sort: Featured</option>
                                    <option value="price-low">Price: Low to High</option>
                                    <option value="price-high">Price: High to Low</option>
                                    <option value="discount">Biggest Discount</option>
                                </select>
                                <ChevronDown size={14} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            </div>
                        </div>
                    </div>

                    {/* Product Cards Grid or Professional Empty State */}
                    {loading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                            {Array(4).fill(0).map((_, i) => (
                                <div key={i} className="bg-white rounded-3xl p-4 border border-slate-200/80 animate-pulse space-y-4">
                                    <div className="aspect-square bg-slate-100 rounded-2xl" />
                                    <div className="h-4 bg-slate-100 rounded w-2/3" />
                                    <div className="h-4 bg-slate-100 rounded w-1/3" />
                                </div>
                            ))}
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center max-w-lg mx-auto">
                            <div className="size-16 rounded-2xl bg-brand-50 text-brand-500 flex items-center justify-center mx-auto mb-4 border border-brand-200">
                                <ShoppingBag size={28} />
                            </div>
                            <h3 className="text-lg font-bold text-slate-900">Storefront Inventory Updating</h3>
                            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                                {products.length === 0 
                                    ? "There are currently no published products in this catalog. Store managers can add products or import inventory from Master HQ." 
                                    : "No products matched your active filters. Try resetting your search or category."}
                            </p>
                            <div className="mt-6 flex items-center justify-center gap-3">
                                {products.length === 0 ? (
                                    <Link
                                        href="/dashboard"
                                        className="px-6 py-2.5 rounded-full bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5"
                                    >
                                        <Store size={14} />
                                        <span>Manage in Master HQ</span>
                                    </Link>
                                ) : (
                                    <button
                                        onClick={() => { setSelectedStore('All'); setSelectedCategory('All'); setSearchTerm(''); setInStockOnly(false); }}
                                        className="px-6 py-2.5 rounded-full bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition"
                                    >
                                        Reset All Filters
                                    </button>
                                )}
                            </div>
                        </div>
                    ) : isMultiStore && viewMode === 'by-store' ? (
                        <div className="space-y-12">
                            {groupedStores.map((storeGroup, groupIdx) => {
                                const isFiltering = Boolean(searchTerm.trim() || selectedCategory !== 'All' || selectedStore !== 'All' || inStockOnly);
                                const isExpanded = isFiltering || Boolean(expandedShelves[storeGroup.slug]);
                                const visibleShelfProducts = isExpanded ? storeGroup.products : storeGroup.products.slice(0, 8);
                                return (
                                <div key={storeGroup.slug} className="space-y-6">
                                    {/* Store Showcase Header Banner */}
                                    <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-white p-5 sm:p-6 rounded-3xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 border border-slate-800">
                                        <div className="flex items-center gap-4 min-w-0">
                                            {storeGroup.avatar ? (
                                                <img
                                                    src={storeGroup.avatar}
                                                    alt={storeGroup.name}
                                                    width={56}
                                                    height={56}
                                                    loading={groupIdx === 0 ? "eager" : "lazy"}
                                                    decoding="async"
                                                    className="size-14 rounded-2xl object-cover bg-white border-2 border-brand-500/50 shadow-md shrink-0"
                                                    onError={(e) => {
                                                        e.currentTarget.style.display = 'none';
                                                        const fb = e.currentTarget.nextElementSibling;
                                                        if (fb) fb.classList.remove('hidden');
                                                    }}
                                                />
                                            ) : null}
                                            <div className={`${storeGroup.avatar ? 'hidden ' : ''}size-14 rounded-2xl bg-brand-500/20 border border-brand-500/40 text-brand-400 font-black text-xl flex items-center justify-center shrink-0`}>
                                                {storeGroup.name.charAt(0).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                                                        {storeGroup.name}
                                                    </h3>
                                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 border border-brand-500/30">
                                                        <CheckCircle2 size={11} /> Verified Creator
                                                    </span>
                                                    <span className="text-[11px] font-mono text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-700">
                                                        {storeGroup.products.length} {storeGroup.products.length === 1 ? 'item' : 'items'}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-slate-300 mt-1 line-clamp-2 max-w-xl">
                                                    {storeGroup.description || 'Direct creator storefront with instant Gumroad checkout.'}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 flex-wrap shrink-0">
                                            <Link
                                                href={`/creator/${storeGroup.slug}`}
                                                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold text-xs border border-slate-700 transition flex items-center gap-1.5"
                                            >
                                                <span>📱 Stan Store</span>
                                            </Link>
                                            <Link
                                                href={`/shop/${storeGroup.slug}`}
                                                className="px-3.5 py-2 rounded-xl bg-brand-500 hover:bg-brand-400 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5"
                                            >
                                                <span>🏪 Shop Catalog</span>
                                                <ArrowRight size={13} />
                                            </Link>
                                        </div>
                                    </div>

                                    {/* Store Products Grid (Windowed for instant TBT & low DOM weight) */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                                        {visibleShelfProducts.map((product, pIdx) => (
                                            <ProductCard 
                                                key={product.id} 
                                                product={product}
                                                cardIndex={groupIdx === 0 ? pIdx : 10 + pIdx}
                                                onOpenCart={() => setCartDrawerOpen(true)}
                                                showShopName={false}
                                            />
                                        ))}
                                    </div>

                                    {!isExpanded && storeGroup.products.length > 8 && (
                                        <div className="pt-2 flex items-center justify-center gap-3 flex-wrap">
                                            <button
                                                type="button"
                                                onClick={() => setExpandedShelves(prev => ({ ...prev, [storeGroup.slug]: true }))}
                                                className="px-6 py-2.5 rounded-2xl bg-white border border-slate-200 hover:border-brand-400 hover:bg-brand-50/40 text-slate-800 font-bold text-xs shadow-xs transition cursor-pointer"
                                            >
                                                Show All {storeGroup.products.length} {storeGroup.name} Items (+{storeGroup.products.length - 8} more) ↓
                                            </button>
                                            <Link
                                                href={`/shop/${storeGroup.slug}`}
                                                className="px-5 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition flex items-center gap-1.5"
                                            >
                                                <span>Full Store Catalog</span>
                                                <ArrowRight size={13} />
                                            </Link>
                                        </div>
                                    )}
                                </div>
                                );
                            })}
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                                {displayedProducts.map((product, idx) => (
                                    <ProductCard 
                                        key={product.id} 
                                        product={product} 
                                        cardIndex={idx}
                                        onOpenCart={() => setCartDrawerOpen(true)}
                                        showShopName={isMultiStore}
                                    />
                                ))}
                            </div>

                            {visibleCount < filteredProducts.length && (
                                <div className="mt-12 text-center">
                                    <button
                                        type="button"
                                        onClick={() => setVisibleCount(prev => Math.min(prev + 24, filteredProducts.length))}
                                        className="px-8 py-3.5 rounded-2xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 font-extrabold text-xs shadow-xs hover:border-slate-300 transition cursor-pointer"
                                    >
                                        Load More Products ({filteredProducts.length - visibleCount} remaining) ↓
                                    </button>
                                </div>
                            )}
                        </>
                    )}

                    {/* Princeton GEO Verified Marketplace Facts Strip */}
                    <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
                            <p className="text-xl font-black text-brand-600">{products.length}+</p>
                            <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mt-0.5">Verified Products</p>
                        </div>
                        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
                            <p className="text-xl font-black text-slate-900">{Math.max(1, groupedStores.length || shopsList.length || 4)}</p>
                            <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mt-0.5">Creator Storefronts</p>
                        </div>
                        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
                            <p className="text-xl font-black text-slate-900">24–48h</p>
                            <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mt-0.5">Tracked Dispatch · Free $50+</p>
                        </div>
                        <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
                            <p className="text-xl font-black text-slate-900">30-Day</p>
                            <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mt-0.5">Buyer Protection</p>
                        </div>
                    </div>

                    {/* Crawlable Storefronts & Full Catalog Directory */}
                    <div className="mt-12 pt-8 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h3 className="text-sm font-black text-slate-900">Browse All Verified Storefronts &amp; Full Catalog</h3>
                            <p className="text-xs text-slate-500 mt-0.5">Direct crawl &amp; quick-jump access to every active shop and catalog page.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <Link
                                href="/shop"
                                className="px-3.5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white font-bold text-xs shadow-xs transition"
                            >
                                All Catalog (/shop)
                            </Link>
                            {(shopsList.length > 0 ? shopsList : [
                                { slug: 'the-lkcj-gel-blaster-shop', name: 'The LKCJ Gel Blaster Shop' },
                                { slug: 'squishy-wang-diy', name: 'Squishy Wang Diy' },
                                { slug: 'hauntdrone', name: 'hauntdrone' }
                            ]).map((st) => (
                                <Link
                                    key={st.slug}
                                    href={`/shop/${encodeURIComponent(st.slug)}`}
                                    className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:border-brand-500 hover:text-brand-600 text-slate-700 font-bold text-xs transition"
                                >
                                    {st.name || st.slug}
                                </Link>
                            ))}
                        </div>
                    </div>

                </div>
            </section>

            {/* 5. Factual & Honest FAQ Section */}
            <section className="py-14 bg-white border-t border-slate-200/80">
                <div className="max-w-4xl mx-auto px-4 sm:px-6">
                    <div className="text-center mb-10">
                        <span className="text-xs font-bold text-brand-500 uppercase tracking-wider">Help & Details</span>
                        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">Frequently Asked Questions</h2>
                    </div>

                    <div className="space-y-4">
                        {[
                            {
                                q: "How does checkout work?",
                                a: "Checkout is processed directly through Gumroad. You will enter your customer and delivery details, then complete payment securely via Gumroad's encrypted checkout window."
                            },
                            {
                                q: "What payment options are supported?",
                                a: "We support all payment methods enabled by Gumroad, including major credit/debit cards, Apple Pay, Google Pay, and PayPal where available."
                            },
                            {
                                q: "How do I receive order confirmation?",
                                a: "Upon completing payment on Gumroad, you will receive an immediate automated email receipt and fulfillment updates directly from the merchant."
                            },
                            {
                                q: "What is the return and refund policy?",
                                a: "Refund and cancellation requests are handled directly by the store merchant in accordance with standard Gumroad customer protection policies."
                            }
                        ].map((faq, i) => (
                            <details key={i} className="group bg-slate-50 p-5 rounded-2xl border border-slate-200/80 open:border-brand-500/50 shadow-xs transition">
                                <summary className="font-bold text-sm text-slate-900 cursor-pointer list-none flex items-center justify-between">
                                    <span>{faq.q}</span>
                                    <ChevronDown size={16} className="text-slate-400 group-open:rotate-180 transition-transform" />
                                </summary>
                                <p className="mt-3 text-xs text-slate-600 leading-relaxed font-normal">
                                    {faq.a}
                                </p>
                            </details>
                        ))}
                    </div>
                </div>
            </section>

            {/* 6. Slide Drawers & Sticky Mobile Navigation */}
            {cartDrawerOpen && (
                <CartDrawer
                    isOpen={cartDrawerOpen}
                    onClose={() => setCartDrawerOpen(false)}
                    products={products}
                    storeSlug={homepageMode === 'all' || homepageMode === 'custom' ? 'all' : (activeStore?.username || 'all')}
                    store={activeStore}
                />
            )}

            {wishlistDrawerOpen && (
                <WishlistDrawer
                    isOpen={wishlistDrawerOpen}
                    onClose={() => setWishlistDrawerOpen(false)}
                    onOpenCart={() => setCartDrawerOpen(true)}
                />
            )}

            <MobileBottomNav
                onOpenCart={() => setCartDrawerOpen(true)}
                onOpenWishlist={() => setWishlistDrawerOpen(true)}
                onFocusSearch={scrollToCatalog}
            />

            {/* 🔥 Live Verified Sales Pop-Up (Social Proof) */}
            <LiveSalesToaster products={products} storeName={activeStore?.name} />

            {/* 🎁 Exit Intent Recovery Modal */}
            <ExitIntentModal />

        </div>
    );
}
