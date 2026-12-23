'use client'
import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Truck, RotateCcw, FileText, Lock, Mail, Smartphone, Package, CheckCircle2 } from 'lucide-react';
import { getSafeImageUrl, handleImageError } from '@/lib/imageUtils';

export default function StorefrontFooter({ store }) {
    const storeSlug = store?.username || store?.slug || store?.name?.toLowerCase().replace(/[^a-z0-9-]+/g, '') || 'shop';
    const storeName = store?.name || 'Official Store';
    const logoSrc = store?.bioProfile?.avatar || store?.avatar || store?.logo;
    const year = new Date().getFullYear();

    return (
        <footer className="bg-brand-500 text-white border-t border-brand-600 text-xs">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-10">
                
                {/* 4-Column Navigation Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                    
                    {/* Brand / About Column */}
                    <div className="space-y-3">
                        <Link href={`/shop/${storeSlug}`} className="flex items-center gap-2.5 group">
                            {logoSrc ? (
                                <img
                                    src={getSafeImageUrl(logoSrc, 'avatar')}
                                    alt={storeName}
                                    className="size-9 rounded-full object-cover border-2 border-white bg-brand-yellow shadow-xs group-hover:scale-105 transition-transform"
                                    onError={(e) => handleImageError(e, 'avatar', storeName)}
                                />
                            ) : (
                                <div className="size-9 rounded-full bg-brand-yellow text-slate-950 font-black flex items-center justify-center text-xs border-2 border-white">
                                    {storeName.charAt(0)}
                                </div>
                            )}
                            <span className="text-sm font-black text-white tracking-tight group-hover:text-brand-yellow transition">
                                {storeName}
                            </span>
                        </Link>
                        <p className="text-white/90 text-xs leading-relaxed">
                            {store?.description || store?.bio || `Direct merchant pricing with fast 3–7 day US & tracked worldwide shipping and a 30-day money-back guarantee.`}
                        </p>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/20 border border-white/25 text-brand-yellow text-[10px] font-bold uppercase tracking-wider">
                            <CheckCircle2 size={11} className="text-brand-yellow" />
                            Verified Independent Merchant
                        </div>
                    </div>

                    {/* Customer Care & Policies Column */}
                    <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3 flex items-center gap-1.5">
                            <ShieldCheck size={14} className="text-brand-yellow" />
                            <span>Info &amp; Policies</span>
                        </h4>
                        <ul className="space-y-2 text-white/90">
                            <li className="border-b border-white/20 pb-1.5">
                                <Link 
                                    href={`/policies/shipping?store=${storeSlug}`} 
                                    className="hover:text-brand-yellow transition flex items-center gap-1.5"
                                >
                                    <Truck size={13} className="text-white/75" />
                                    <span>Shipping &amp; Delivery Policy</span>
                                </Link>
                            </li>
                            <li className="border-b border-white/20 pb-1.5">
                                <Link 
                                    href={`/policies/refund?store=${storeSlug}`} 
                                    className="hover:text-brand-yellow transition flex items-center gap-1.5"
                                >
                                    <RotateCcw size={13} className="text-white/75" />
                                    <span>Refund &amp; Return Policy (30 Days)</span>
                                </Link>
                            </li>
                            <li className="border-b border-white/20 pb-1.5">
                                <Link 
                                    href={`/policies/privacy?store=${storeSlug}`} 
                                    className="hover:text-brand-yellow transition flex items-center gap-1.5"
                                >
                                    <Lock size={13} className="text-white/75" />
                                    <span>Privacy Policy (GDPR / CCPA)</span>
                                </Link>
                            </li>
                            <li>
                                <Link 
                                    href={`/policies/terms?store=${storeSlug}`} 
                                    className="hover:text-brand-yellow transition flex items-center gap-1.5"
                                >
                                    <FileText size={13} className="text-white/75" />
                                    <span>Terms of Service</span>
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Store Quick Links Column */}
                    <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3 flex items-center gap-1.5">
                            <Package size={14} className="text-brand-yellow" />
                            <span>Quick Links</span>
                        </h4>
                        <ul className="space-y-2 text-white/90">
                            <li className="border-b border-white/20 pb-1.5">
                                <Link 
                                    href={`/shop/${storeSlug}`} 
                                    className="hover:text-brand-yellow transition"
                                >
                                    Catalog &amp; All Items
                                </Link>
                            </li>
                            <li className="border-b border-white/20 pb-1.5">
                                <Link 
                                    href={`/creator/${storeSlug}`} 
                                    className="hover:text-white transition flex items-center gap-1.5 font-bold text-brand-yellow"
                                >
                                    <Smartphone size={13} />
                                    <span>Link-in-Bio Quick Shop</span>
                                </Link>
                            </li>
                            <li className="border-b border-white/20 pb-1.5">
                                <Link 
                                    href={`/shop/${storeSlug}/track`} 
                                    className="hover:text-brand-yellow transition flex items-center gap-1.5"
                                >
                                    <Truck size={13} />
                                    <span>Track Your Order</span>
                                </Link>
                            </li>
                            <li>
                                <Link 
                                    href={`/contact?store=${storeSlug}`} 
                                    className="hover:text-brand-yellow transition flex items-center gap-1.5"
                                >
                                    <Mail size={13} />
                                    <span>Contact Merchant Support</span>
                                </Link>
                            </li>
                        </ul>
                    </div>

                    {/* Secure Checkout & Payment Security Column */}
                    <div className="space-y-3">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-white mb-1 flex items-center gap-1.5">
                            <Lock size={14} className="text-brand-yellow" />
                            <span>100% Secure Checkout</span>
                        </h4>
                        <p className="text-[11px] text-white/90 leading-relaxed">
                            Orders are processed with 256-bit bank-grade SSL encryption via Gumroad &amp; Stripe. Your payment data is never stored.
                        </p>
                    </div>

                </div>
            </div>

            {/* Bottom Solid Black Copyright & Payment Bar */}
            <div className="bg-black text-neutral-400 py-5 px-4 sm:px-6 lg:px-8 border-t border-white/10">
                <div className="max-w-7xl mx-auto flex flex-col items-center gap-3 text-[11px]">
                    <div className="flex flex-wrap justify-center gap-2">
                        {['VISA', 'Mastercard', 'AMEX', 'Discover', 'Apple Pay', 'Google Pay', 'PayPal'].map((card, i) => (
                            <span key={i} className="px-2.5 py-1 rounded bg-neutral-800 text-[10px] font-bold text-neutral-300">
                                {card}
                            </span>
                        ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-4 uppercase text-[10px] font-semibold tracking-wider text-neutral-400">
                        <Link href={`/policies/shipping?store=${storeSlug}`} className="hover:text-white transition">
                            Shipping
                        </Link>
                        <span>•</span>
                        <Link href={`/policies/refund?store=${storeSlug}`} className="hover:text-white transition">
                            Refunds &amp; Returns
                        </Link>
                        <span>•</span>
                        <Link href={`/policies/privacy?store=${storeSlug}`} className="hover:text-white transition">
                            Privacy Policy
                        </Link>
                        <span>•</span>
                        <Link href={`/policies/terms?store=${storeSlug}`} className="hover:text-white transition">
                            Terms
                        </Link>
                    </div>
                    <p className="text-neutral-500">© {year} {storeName}. All rights reserved.</p>
                </div>
            </div>
        </footer>
    );
}
