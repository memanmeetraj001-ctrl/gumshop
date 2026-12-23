'use client'

import React, { useState, useEffect } from 'react';
import { 
    X, 
    ShieldCheck, 
    Lock, 
    ShoppingBag, 
    AlertCircle,
    ArrowRight,
    ArrowLeft,
    CheckCircle2,
    Truck,
    User,
    Mail,
    Phone,
    MapPin,
    ExternalLink,
    Sparkles
} from 'lucide-react';
import { getActiveStoreSync } from '@/lib/activeStore';
import { getSafeImageUrl, handleImageError } from '@/lib/imageUtils';
import toast from 'react-hot-toast';

const US_STATES = [
    ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
    ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'],
    ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'],
    ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'],
    ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'], ['MS', 'Mississippi'],
    ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'], ['NH', 'New Hampshire'],
    ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'], ['ND', 'North Dakota'],
    ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'],
    ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'],
    ['VT', 'Vermont'], ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'],
    ['WY', 'Wyoming']
];

export default function GumroadIframeModal({
    isOpen,
    onClose,
    product,
    items = [],
    total,
    shippingFee = 0,
    rushFee = 0,
    gumroadUrl,
    orderSessionId,
    storeId: passedStoreId,
    storeSlug: passedStoreSlug
}) {
    // 2-Step Checkout State: 'address' -> 'payment'
    const [checkoutStep, setCheckoutStep] = useState('address'); // 'address' | 'payment'
    const [hasOrderBump, setHasOrderBump] = useState(false);
    const [isIframeLoading, setIsIframeLoading] = useState(true);
    const [iframeFailed, setIframeFailed] = useState(false);
    const [customLinkInput, setCustomLinkInput] = useState('');
    const [isSavingLink, setIsSavingLink] = useState(false);

    // Timeout safety for mobile browsers to ensure customer can always complete checkout
    useEffect(() => {
        if (checkoutStep === 'payment' && isIframeLoading) {
            const timer = setTimeout(() => {
                setIsIframeLoading(false);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [checkoutStep, isIframeLoading]);

    // Customer Information for Pre-fill and Receipts
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        address: '',
        city: '',
        state: '',
        zip: '',
        country: 'United States'
    });

    // Prefill form from localStorage on open
    useEffect(() => {
        if (isOpen && typeof window !== 'undefined') {
            try {
                const savedEmail = localStorage.getItem('gumshop_customer_email') || '';
                const savedName = localStorage.getItem('gumshop_customer_name') || '';
                const savedPhone = localStorage.getItem('gumshop_customer_phone') || '';
                const savedAddress = localStorage.getItem('gumshop_customer_address') || '';
                const savedCity = localStorage.getItem('gumshop_customer_city') || '';
                const savedState = localStorage.getItem('gumshop_customer_state') || '';
                const savedZip = localStorage.getItem('gumshop_customer_zip') || '';
                const savedCountry = localStorage.getItem('gumshop_customer_country') || 'United States';

                if (savedEmail || savedName) {
                    setFormData(prev => ({
                        ...prev,
                        email: savedEmail || prev.email,
                        name: savedName || prev.name,
                        phone: savedPhone || prev.phone,
                        address: savedAddress || prev.address,
                        city: savedCity || prev.city,
                        state: savedState || prev.state,
                        zip: savedZip || prev.zip,
                        country: savedCountry || prev.country
                    }));
                }
            } catch (e) {}
            // Reset to address step when opened
            setCheckoutStep('address');
            setIsIframeLoading(true);
            setIframeFailed(false);
        }
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && onClose) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    // Line items list
    const orderItems = items.length > 0 ? items : (product ? [{
        id: product.id,
        name: product.name,
        price: parseFloat(product.price || 0),
        quantity: 1,
        image: product.image || (product.images && product.images[0]) || '',
        gumroadUrl: product.gumroadUrl || ''
    }] : []);

    const hasRushFeePassed = parseFloat(rushFee || 0) > 0;
    const alreadyHasRush = hasRushFeePassed || orderItems.some(i => 
        i.id === 'addon_priority_rush_insurance' || 
        i.productId === 'addon_priority_rush_insurance' ||
        (i.name && (i.name.toLowerCase().includes('priority rush') || i.name.toLowerCase().includes('rush processing')))
    );

    const itemsSubtotal = orderItems.reduce((acc, item) => acc + (parseFloat(item.price || 0) * (item.quantity || 1)), 0);
    const baseOrderTotal = total !== undefined 
        ? parseFloat(total) 
        : Math.round((itemsSubtotal + parseFloat(shippingFee || 0) + (hasRushFeePassed ? 4.99 : 0)) * 100) / 100;
    const orderTotal = Math.round((baseOrderTotal + (!alreadyHasRush && hasOrderBump ? 4.99 : 0)) * 100) / 100;

    const activeStore = getActiveStoreSync();
    const storeName = activeStore?.name || product?.storeName || 'GumShop Store';
    const storeId = passedStoreId || activeStore?.id || product?.storeId || 'store_default';
    const cleanSlug = (passedStoreSlug || activeStore?.username || activeStore?.id || storeId || '').toLowerCase().replace(/^store_/, '').trim();

    // Resolve base Gumroad URL
    const persistentUrl = typeof window !== 'undefined' 
        ? ((cleanSlug ? localStorage.getItem(`gumroad_url_${cleanSlug}`) : '') || localStorage.getItem('gumshop_gumroad_url') || localStorage.getItem('gumroad_product_url') || '') 
        : '';
    const itemWithUrl = orderItems.find(i => i.gumroadUrl);
    
    let baseGumroadUrl = (
        gumroadUrl || 
        product?.gumroadUrl || 
        itemWithUrl?.gumroadUrl || 
        activeStore?.gumroadProductUrl || 
        activeStore?.gumroadUrl || 
        persistentUrl || 
        ''
    ).trim();

    if (!baseGumroadUrl || baseGumroadUrl.includes('gumroad.com/l/gumshop-order') || baseGumroadUrl.endsWith('/gumshop-order') || baseGumroadUrl.includes('gumroad.com/l/gumshop-checkout')) {
        baseGumroadUrl = '';
    }

    // Build the final checkout URL preserving authoritative parameters when URL already came from server
    const sid = orderSessionId || `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    let finalCheckoutUrl = '';

    if (baseGumroadUrl) {
        try {
            const raw = baseGumroadUrl.startsWith('http') ? baseGumroadUrl : `https://${baseGumroadUrl}`;
            const urlObj = new URL(raw);
            const hasServerUrl = Boolean(urlObj.searchParams.get('order_id'));
            urlObj.searchParams.set('wanted', 'true');
            if (!hasServerUrl && orderTotal > 0) {
                urlObj.searchParams.set('price', orderTotal.toFixed(2));
            } else if (!alreadyHasRush && hasOrderBump && orderTotal > 0) {
                urlObj.searchParams.set('price', orderTotal.toFixed(2));
            }
            if (!hasServerUrl && shippingFee > 0) {
                urlObj.searchParams.set('shipping_fee', parseFloat(shippingFee).toFixed(2));
            }
            if (formData.email) {
                urlObj.searchParams.set('email', formData.email.trim());
            }
            if (formData.name) {
                urlObj.searchParams.set('full_name', formData.name.trim());
            }
            if (!urlObj.searchParams.get('order_id')) {
                urlObj.searchParams.set('order_id', sid);
            }
            if (!urlObj.searchParams.get('store_id')) {
                urlObj.searchParams.set('store_id', storeId);
            }
            if (!urlObj.searchParams.get('items')) {
                const itemsSummary = orderItems
                    .map(i => `${i.quantity || 1}x ${String(i.name || '').replace(/(\([^)]+\))\s*\1+/g, '$1').trim()}`)
                    .join(', ');
                urlObj.searchParams.set('items', itemsSummary);
            }

            if (typeof window !== 'undefined') {
                const activeCoupon = sessionStorage.getItem('active_coupon');
                if (activeCoupon && !urlObj.searchParams.get('offer_code')) {
                    urlObj.searchParams.set('offer_code', activeCoupon.trim());
                }
                if (!urlObj.searchParams.get('redirect_url')) {
                    const effectiveSid = urlObj.searchParams.get('order_id') || sid;
                    const origin = window.location.origin;
                    const thankYouRedirect = `${origin}/thank-you?orderId=${encodeURIComponent(effectiveSid)}&store=${encodeURIComponent(storeId)}&total=${orderTotal.toFixed(2)}`;
                    urlObj.searchParams.set('redirect_url', thankYouRedirect);
                }
            }

            finalCheckoutUrl = urlObj.href;
        } catch {
            finalCheckoutUrl = baseGumroadUrl;
        }
    }

    const saveCustomerInfo = () => {
        if (typeof window !== 'undefined') {
            try {
                if (formData.email) localStorage.setItem('gumshop_customer_email', formData.email.trim());
                if (formData.name) localStorage.setItem('gumshop_customer_name', formData.name.trim());
                if (formData.phone) localStorage.setItem('gumshop_customer_phone', formData.phone.trim());
                if (formData.address) localStorage.setItem('gumshop_customer_address', formData.address.trim());
                if (formData.city) localStorage.setItem('gumshop_customer_city', formData.city.trim());
                if (formData.state) localStorage.setItem('gumshop_customer_state', formData.state.trim());
                if (formData.zip) localStorage.setItem('gumshop_customer_zip', formData.zip.trim());
                if (formData.country) localStorage.setItem('gumshop_customer_country', formData.country.trim());
            } catch {}
        }
    };

    // Step 1 -> Step 2 Validation Handler
    const handleProceedToPayment = (e) => {
        e.preventDefault();
        if (!formData.name.trim()) {
            toast.error("Please enter your full name");
            return;
        }
        if (!formData.email.trim() || !formData.email.includes('@')) {
            toast.error("Please enter a valid email address");
            return;
        }
        if (!formData.address.trim()) {
            toast.error("Please enter your shipping address");
            return;
        }

        saveCustomerInfo();
        setCheckoutStep('payment');
        setIsIframeLoading(true);
        setIframeFailed(false);
    };

    // Quick save Gumroad product link if store didn't have one configured
    const handleSaveCustomLink = (e) => {
        e.preventDefault();
        if (!customLinkInput.trim() || !customLinkInput.includes('gumroad.com')) {
            toast.error("Please enter a valid Gumroad product link (e.g., https://gumroad.com/l/your-product)");
            return;
        }

        setIsSavingLink(true);
        try {
            const clean = customLinkInput.trim();
            if (typeof window !== 'undefined') {
                const active = getActiveStoreSync();
                const cleanSlug = (active?.username || active?.id || storeId || 'shop').toLowerCase().replace(/^store_/, '').trim();
                localStorage.setItem(`gumroad_url_${cleanSlug}`, clean);
                localStorage.setItem('gumshop_gumroad_url', clean);
                localStorage.setItem('gumroad_product_url', clean);
                if (active) {
                    active.gumroadProductUrl = clean;
                    active.gumroadUrl = clean;
                    localStorage.setItem(`store_${active.username || active.id}`, JSON.stringify(active));
                    localStorage.setItem(`cloned_store_${active.username || active.id}`, JSON.stringify(active));
                }
            }

            toast.success("Gumroad link connected! Loading payment...");
            setCustomLinkInput('');
        } catch {
            toast.error("Failed to save Gumroad link");
        } finally {
            setIsSavingLink(false);
        }
    };

    return (
        <div 
            role="dialog"
            aria-modal="true"
            aria-label="Secure Checkout Modal"
            className={`fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs animate-in fade-in ${
                checkoutStep === 'payment' ? 'p-0 sm:p-4' : 'p-2 sm:p-4'
            }`}
            onClick={onClose}
        >
            <div 
                className={`bg-white shadow-2xl w-full border-black overflow-hidden flex flex-col animate-in zoom-in-95 ${
                    checkoutStep === 'payment'
                        ? 'h-[100dvh] sm:h-auto sm:max-h-[94vh] sm:max-w-2xl rounded-none sm:rounded-3xl border-0 sm:border-2'
                        : 'max-w-xl max-h-[92vh] rounded-3xl border-2'
                }`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Modal Top Header */}
                <div className="px-3 py-2.5 sm:px-6 sm:py-3.5 bg-black text-white flex items-center justify-between gap-2 shrink-0 border-b border-black">
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <div className="flex items-center gap-1.5 font-black tracking-tight text-base sm:text-lg text-white shrink-0">
                            <div className="size-6 sm:size-7 rounded-full bg-[#ff90e8] text-black flex items-center justify-center font-black text-sm sm:text-base shadow-xs">
                                <span>g</span>
                            </div>
                            <span className="font-extrabold text-white text-sm sm:text-base tracking-tighter">gumroad</span>
                        </div>

                        <div className="h-4 w-px bg-slate-700 mx-0.5 hidden sm:block" />

                        <div className="flex items-center gap-1 bg-[#ff90e8]/20 border border-[#ff90e8]/40 px-2 sm:px-2.5 py-0.5 rounded-full text-[10px] font-bold text-[#ff90e8] whitespace-nowrap shrink-0">
                            <Lock size={10} className="shrink-0" />
                            <span className="sm:hidden">{checkoutStep === 'address' ? 'Step 1/2' : 'Step 2: Pay'}</span>
                            <span className="hidden sm:inline">{checkoutStep === 'address' ? 'Step 1: Customer Details' : 'Step 2: In-Frame Payment'}</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        {checkoutStep === 'payment' && (
                            <button
                                type="button"
                                onClick={() => setCheckoutStep('address')}
                                className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap shrink-0"
                                title="Edit details"
                            >
                                <ArrowLeft size={11} className="shrink-0" />
                                <span className="sm:hidden">Edit</span>
                                <span className="hidden sm:inline">Edit Details</span>
                            </button>
                        )}
                        {checkoutStep === 'payment' && finalCheckoutUrl && (
                            <a
                                href={finalCheckoutUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 bg-slate-800 hover:bg-slate-700 px-2 sm:px-2.5 py-1 rounded-lg transition cursor-pointer whitespace-nowrap shrink-0"
                                title="Open checkout in new window"
                            >
                                <ExternalLink size={11} className="shrink-0" />
                                <span className="hidden sm:inline">New Tab</span>
                            </a>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Close checkout"
                            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-full transition cursor-pointer shrink-0"
                        >
                            <X size={18} />
                        </button>
                    </div>
                </div>

                {/* Modal Body */}
                <div className={`flex-1 overflow-y-auto flex flex-col ${checkoutStep === 'payment' ? 'p-2 sm:p-5 gap-2.5' : 'p-4 sm:p-6 space-y-4'}`}>

                    {/* Order Summary Ribbon (Full on Step 1; collapsed on Step 2 to maximize payment frame) */}
                    {checkoutStep === 'address' && (
                    <div className="p-3.5 rounded-2xl bg-[#ff90e8]/10 border-2 border-black flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            {orderItems[0]?.image ? (
                                <img 
                                    src={getSafeImageUrl(orderItems[0].image)} 
                                    alt={orderItems[0].name || "Order Item"} 
                                    onError={(e) => handleImageError(e, 'product')}
                                    className="size-11 rounded-xl object-cover border-2 border-black shrink-0 bg-white shadow-xs" 
                                />
                            ) : (
                                <div className="size-11 rounded-xl bg-black text-[#ff90e8] flex items-center justify-center shrink-0 border-2 border-black">
                                    <ShoppingBag size={18} />
                                </div>
                            )}
                            <div className="min-w-0">
                                <h4 className="font-black text-xs sm:text-sm text-black truncate">
                                    {orderItems.length === 1 
                                        ? orderItems[0].name 
                                        : `${orderItems[0]?.name || 'Item'} + ${orderItems.length - 1} more`}
                                </h4>
                                <p className="text-[11px] text-slate-600 font-semibold truncate">
                                    Store: <span className="text-black font-bold">{storeName}</span>
                                </p>
                            </div>
                        </div>

                        <div className="text-right shrink-0">
                            <span className="text-[10px] uppercase font-bold text-slate-500 block">Total:</span>
                            <div className="text-xl font-black text-black tracking-tight leading-none">
                                ${orderTotal.toFixed(2)}
                            </div>
                        </div>
                    </div>
                    )}

                    {/* ─── STEP 1: MIDDLE PAGE TO COLLECT ADDRESS & DATA ─── */}
                    {checkoutStep === 'address' && (
                        <form onSubmit={handleProceedToPayment} className="space-y-4">
                            <div className="border-b border-slate-200 pb-2">
                                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                                    <User size={15} className="text-black" />
                                    <span>Customer & Shipping Information</span>
                                </h3>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    Please enter your delivery details before proceeding to payment.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        Full Name <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <User size={13} className="absolute left-3 top-3 text-slate-400" />
                                        <input
                                            type="text"
                                            required
                                            autoComplete="name"
                                            placeholder="John Doe"
                                            value={formData.name}
                                            onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                                            className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        Email Address <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <Mail size={13} className="absolute left-3 top-3 text-slate-400" />
                                        <input
                                            type="email"
                                            required
                                            autoComplete="email"
                                            placeholder="john@example.com"
                                            value={formData.email}
                                            onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                                            className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        Phone Number (Optional · SMS Tracking)
                                    </label>
                                    <div className="relative">
                                        <Phone size={13} className="absolute left-3 top-3 text-slate-400" />
                                        <input
                                            type="tel"
                                            autoComplete="tel"
                                            placeholder="+1 (555) 000-0000"
                                            value={formData.phone}
                                            onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                                            className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        Country / Region <span className="text-rose-500">*</span>
                                    </label>
                                    <select
                                        autoComplete="country-name"
                                        value={formData.country}
                                        onChange={(e) => setFormData(prev => ({ ...prev, country: e.target.value }))}
                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition cursor-pointer"
                                    >
                                        <option value="United States">United States (US)</option>
                                        <option value="Canada">Canada (CA)</option>
                                        <option value="United Kingdom">United Kingdom (UK)</option>
                                        <option value="Australia">Australia (AU)</option>
                                        <option value="Germany">Germany / EU</option>
                                        <option value="France">France / EU</option>
                                        <option value="New Zealand">New Zealand (NZ)</option>
                                        <option value="Singapore">Singapore / Asia</option>
                                        <option value="Worldwide / Other">Worldwide / Other Country</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                    Street Address <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <MapPin size={13} className="absolute left-3 top-3 text-slate-400" />
                                    <input
                                        type="text"
                                        required
                                        autoComplete="street-address"
                                        placeholder="123 Main St, Apt 4B"
                                        value={formData.address}
                                        onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
                                        className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2">
                                <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">City <span className="text-rose-500">*</span></label>
                                    <input
                                        type="text"
                                        required
                                        autoComplete="address-level2"
                                        placeholder="Austin"
                                        value={formData.city}
                                        onChange={(e) => setFormData(prev => ({ ...prev, city: e.target.value }))}
                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        {formData.country === 'United States' ? 'State' : 'State / Prov'} <span className="text-rose-500">*</span>
                                    </label>
                                    {formData.country === 'United States' ? (
                                        <select
                                            required
                                            autoComplete="address-level1"
                                            value={formData.state}
                                            onChange={(e) => setFormData(prev => ({ ...prev, state: e.target.value }))}
                                            className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition cursor-pointer"
                                        >
                                            <option value="">Select State</option>
                                            {US_STATES.map(([abbr, label]) => (
                                                <option key={abbr} value={abbr}>{abbr} — {label}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <input
                                            type="text"
                                            required
                                            autoComplete="address-level1"
                                            placeholder="ON / State"
                                            value={formData.state}
                                            onChange={(e) => setFormData(prev => ({ ...prev, state: e.target.value }))}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition"
                                        />
                                    )}
                                </div>

                                <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        {formData.country === 'United States' ? 'ZIP Code' : 'Postal / ZIP'} <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        autoComplete="postal-code"
                                        inputMode={formData.country === 'United States' ? 'numeric' : 'text'}
                                        pattern={formData.country === 'United States' ? '[0-9]{5}(-[0-9]{4})?' : undefined}
                                        title={formData.country === 'United States' ? 'Enter a 5-digit US ZIP code (e.g. 78701)' : undefined}
                                        placeholder="78701"
                                        value={formData.zip}
                                        onChange={(e) => setFormData(prev => ({ ...prev, zip: e.target.value }))}
                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 outline-none focus:border-black focus:bg-white transition"
                                    />
                                </div>
                            </div>

                            {/* ⚡ Priority Express Shipping Bump Checkbox or Active Indicator */}
                            {alreadyHasRush ? (
                                <div className="p-3.5 rounded-2xl bg-brand-50 border-2 border-brand-300 flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-2.5">
                                        <div className="size-6 rounded-full bg-brand-500 text-white flex items-center justify-center shrink-0">
                                            <ShieldCheck size={14} className="stroke-[2.5]" />
                                        </div>
                                        <div>
                                            <p className="font-extrabold text-slate-900 leading-tight">Priority Dispatch & Safe Transit Active</p>
                                            <p className="text-[11px] text-slate-500">Warehouse expedited fulfillment + transit insurance included</p>
                                        </div>
                                    </div>
                                    <span className="text-xs font-black text-brand-600 bg-white px-2 py-0.5 rounded-md border border-brand-200">
                                        Included
                                    </span>
                                </div>
                            ) : (
                                <div className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${hasOrderBump ? 'bg-amber-50/90 border-amber-400 shadow-sm ring-2 ring-amber-400/20' : 'bg-slate-50 border-slate-200 hover:border-slate-300'}`}>
                                    <label className="flex items-start gap-3 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={hasOrderBump}
                                            onChange={(e) => setHasOrderBump(e.target.checked)}
                                            className="mt-0.5 size-4 rounded accent-black text-black cursor-pointer"
                                        />
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full">
                                                    🚀 PRIORITY DISPATCH & SAFE TRANSIT
                                                </span>
                                                <span className="text-xs font-bold text-slate-900">
                                                    Upgrade to Priority Express Courier Shipping & Transit Insurance
                                                </span>
                                                <span className="text-xs font-black text-brand-500">
                                                    +$4.99 <span className="line-through text-slate-400 font-normal text-[11px]">$12.00</span>
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                                                Skip the fulfillment queue! Your parcel is prioritized at our warehouse, packed with heavy-duty transit protection, and dispatched within 24 hours with real-time courier tracking sent via SMS & email.
                                            </p>
                                        </div>
                                    </label>
                                </div>
                            )}

                            <button
                                type="submit"
                                className="w-full mt-2 py-3.5 px-6 rounded-2xl bg-black hover:bg-slate-900 active:scale-98 text-white font-extrabold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <span>Continue to Payment (${orderTotal.toFixed(2)})</span>
                                <ArrowRight size={16} />
                            </button>

                            <div className="pt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10.5px] font-semibold text-slate-500">
                                <span>Tracked US (3–7d) &amp; Worldwide Delivery</span>
                                <span>•</span>
                                <span>30-Day Returns</span>
                                <span>•</span>
                                <span>Apple Pay · Visa · Mastercard · PayPal</span>
                            </div>
                        </form>
                    )}

                    {/* ─── STEP 2: CLEAN DIRECT IN-FRAME GUMROAD CHECKOUT ─── */}
                    {checkoutStep === 'payment' && (
                        <div className="flex-1 flex flex-col gap-2 min-h-0">
                            {/* Shipping to Summary Ribbon */}
                            <div className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-700 shrink-0">
                                <div className="flex items-center gap-2 min-w-0">
                                    <Truck size={14} className="text-brand-500 shrink-0" />
                                    <span className="truncate">
                                        <strong className="text-black">${orderTotal.toFixed(2)}</strong> • Ship to <strong className="text-black">{formData.name}</strong> ({formData.city || formData.country})
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setCheckoutStep('address')}
                                    className="text-[10px] font-bold text-slate-600 hover:text-black underline shrink-0 cursor-pointer"
                                >
                                    Change
                                </button>
                            </div>

                            {finalCheckoutUrl ? (
                                /* Direct Inframe Window */
                                <div className="relative rounded-xl sm:rounded-2xl border border-slate-200 sm:border-2 sm:border-black overflow-hidden bg-white flex-1 min-h-[520px] sm:min-h-[560px] flex flex-col shadow-inner">
                                    {isIframeLoading && !iframeFailed && (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-white z-10 p-6 text-center">
                                            <div className="size-8 border-3 border-black/20 border-t-black rounded-full animate-spin mb-3" />
                                            <p className="text-xs font-bold text-black">Opening Secure Payment Terminal...</p>
                                            <p className="text-[11px] text-slate-500 mt-1">Direct Gumroad Session for ${orderTotal.toFixed(2)}</p>
                                            <a
                                                href={finalCheckoutUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="mt-3 text-[11px] font-bold text-slate-700 hover:text-black underline inline-flex items-center gap-1"
                                            >
                                                <span>Opening slow or on mobile Safari? Tap here</span>
                                                <ExternalLink size={11} />
                                            </a>
                                        </div>
                                    )}

                                    {iframeFailed ? (
                                        <div className="p-8 text-center space-y-3 my-auto">
                                            <AlertCircle size={32} className="mx-auto text-amber-500" />
                                            <h5 className="font-black text-sm text-black">Payment Terminal Window Required</h5>
                                            <p className="text-xs text-slate-600 max-w-sm mx-auto">
                                                Gumroad security policies require this transaction to open in an official window.
                                            </p>
                                            <a
                                                href={finalCheckoutUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="py-3 px-6 bg-black hover:bg-slate-900 text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 cursor-pointer transition shadow-md"
                                            >
                                                <ExternalLink size={14} />
                                                <span>Complete Payment on Gumroad</span>
                                            </a>
                                        </div>
                                    ) : (
                                        <iframe
                                            src={finalCheckoutUrl}
                                            className="w-full h-full flex-1 min-h-[520px] sm:min-h-[560px] border-0 block bg-white"
                                            style={{ width: '100%', maxWidth: '100%' }}
                                            onLoad={() => setIsIframeLoading(false)}
                                            onError={() => {
                                                setIsIframeLoading(false);
                                                setIframeFailed(true);
                                            }}
                                            allow="payment *"
                                            title="Gumroad Checkout"
                                        />
                                    )}
                                </div>
                            ) : (
                                /* Secure connecting fallback state */
                                <div className="p-8 text-center space-y-3 bg-white rounded-2xl border-2 border-black my-auto">
                                    <div className="size-8 border-3 border-black/20 border-t-black rounded-full animate-spin mx-auto mb-2" />
                                    <h5 className="font-black text-sm text-black">Opening Secure Payment Terminal...</h5>
                                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                                        Preparing encrypted Gumroad checkout window for ${orderTotal.toFixed(2)}.
                                    </p>
                                    <a
                                        href={`https://gumroad.com/l/gumshop-checkout?wanted=true&price=${orderTotal.toFixed(2)}&order_id=${encodeURIComponent(sid)}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="py-2.5 px-5 bg-black hover:bg-slate-900 text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 cursor-pointer transition shadow-md mt-2"
                                    >
                                        <ExternalLink size={13} />
                                        <span>Proceed to Gumroad Checkout</span>
                                    </a>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Trust Guarantees */}
                    <div className={`p-3 bg-brand-50/60 rounded-2xl border border-brand-200/80 flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-brand-900 shrink-0 ${checkoutStep === 'payment' ? 'hidden sm:flex' : 'flex'}`}>
                        <div className="flex items-center gap-2">
                            <ShieldCheck size={16} className="text-brand-500 shrink-0" />
                            <span className="font-bold">🔒 100% Encrypted Checkout • Verified Merchant Protection via Gumroad</span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-600 font-semibold text-[10px] sm:self-center">
                            <span className="flex items-center gap-1">
                                <Lock size={11} className="text-brand-600" />
                                <span>256-bit SSL</span>
                            </span>
                            <span>•</span>
                            <span>PCI-DSS Tier-1</span>
                            <span>•</span>
                            <span className="text-brand-600 font-bold">Instant Receipt</span>
                        </div>
                    </div>

                </div>

                {/* Modal Bottom Footer */}
                <div className="p-3 bg-black text-white flex items-center justify-between text-[11px] px-4 sm:px-6 shrink-0 border-t border-black">
                    <div className="flex items-center gap-2">
                        <span className="font-bold text-[#ff90e8]">gumroad</span>
                        <span className="text-slate-400">• Official Checkout Engine</span>
                    </div>
                    <span className="text-slate-400">Zero fake checkout • Verified payments only</span>
                </div>
            </div>
        </div>
    );
}
