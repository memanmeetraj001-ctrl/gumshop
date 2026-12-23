'use client'
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock, Eye, FileText, ArrowLeft, Mail } from 'lucide-react';

export default function PrivacyPolicyPage() {
    const [storeSlug, setStoreSlug] = useState('');
    const [storeName, setStoreName] = useState('');

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const slug = params.get('store');
            if (slug) {
                setStoreSlug(slug);
                fetch(`/api/store/data?slug=${encodeURIComponent(slug)}`)
                    .then(r => r.json())
                    .then(d => {
                        if (d.success && d.store?.name) {
                            setStoreName(d.store.name);
                        } else {
                            setStoreName(slug.replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase()));
                        }
                    })
                    .catch(() => {
                        setStoreName(slug.replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase()));
                    });
            }
        }
    }, []);

    const backUrl = storeSlug ? `/shop/${storeSlug}` : '/';
    const backText = storeName ? `Return to ${storeName}` : 'Return to Home';

    return (
        <div className="bg-slate-50 py-10 px-4 sm:px-6 lg:px-8">
            <div className="max-w-4xl mx-auto">
                {/* Back to Shop */}
                <Link
                    href={backUrl}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-600 transition mb-6"
                >
                    <ArrowLeft size={14} />
                    <span>{backText}</span>
                </Link>

                <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-12 shadow-sm">
                    {/* Header */}
                    <div className="flex items-center gap-3 pb-6 border-b border-slate-100">
                        <div className="size-12 rounded-2xl bg-brand-100 text-brand-600 flex items-center justify-center shrink-0">
                            <ShieldCheck size={24} />
                        </div>
                        <div>
                            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600 bg-brand-50 px-2.5 py-0.5 rounded-full">
                                {storeName ? `${storeName} • Legal & Trust` : 'Legal & Trust'}
                            </span>
                            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 mt-1">
                                Privacy Policy
                            </h1>
                            <p className="text-xs text-slate-400 mt-0.5">
                                Last updated: December 2026 • Compliant with U.S. State Privacy Laws (CCPA / CPRA, VCDPA, CPA) &amp; GDPR
                            </p>
                        </div>
                    </div>

                    {/* Content Sections */}
                    <div className="mt-8 space-y-8 text-sm text-slate-600 leading-relaxed">
                        <section>
                            <h2 className="text-base font-bold text-slate-900 mb-2 flex items-center gap-2">
                                <Lock size={16} className="text-brand-500" />
                                <span>1. Overview & Commitment to Your Privacy</span>
                            </h2>
                            <p>
                                Welcome to GumShop (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;). We respect your privacy and are committed to protecting personal information collected through our online storefronts, checkout portals, and tracking systems. This Privacy Policy outlines what information we collect, why we collect it, and your legal rights regarding your personal data.
                            </p>
                        </section>

                        <section>
                            <h2 className="text-base font-bold text-slate-900 mb-2 flex items-center gap-2">
                                <Eye size={16} className="text-brand-500" />
                                <span>2. Information We Collect</span>
                            </h2>
                            <ul className="list-disc list-inside space-y-1.5 pl-2">
                                <li><strong>Order & Fulfillment Data:</strong> When you place an order, we collect your name, shipping address, email address, phone number, and purchased items solely to fulfill and track your package.</li>
                                <li><strong>Payment Information:</strong> All card payments and wallet transactions are processed via 256-bit encrypted checkout rails (Gumroad, Stripe, Apple Pay). We never store or view raw credit card numbers on our servers.</li>
                                <li><strong>Device & Browsing Data:</strong> We may collect browser type, IP address, and anonymized conversion analytics to optimize store speed and prevent fraudulent transactions.</li>
                            </ul>
                        </section>

                        <section>
                            <h2 className="text-base font-bold text-slate-900 mb-2 flex items-center gap-2">
                                <FileText size={16} className="text-brand-500" />
                                <span>3. How We Use Your Data</span>
                            </h2>
                            <p>We process customer data solely for authentic e-commerce operations:</p>
                            <ul className="list-disc list-inside space-y-1.5 pl-2 mt-2">
                                <li>Processing, shipping, and delivering orders.</li>
                                <li>Sending automated package tracking updates and receipts.</li>
                                <li>Preventing fraudulent payments and protecting store integrity.</li>
                                <li>Providing 24/7 customer care and answering refund requests.</li>
                            </ul>
                            <p className="mt-2 font-semibold text-slate-800">
                                We will NEVER sell, rent, or trade your personal data to third-party data brokers.
                            </p>
                        </section>

                        <section>
                            <h2 className="text-base font-bold text-slate-900 mb-2">
                                4. Cookies & Tracking
                            </h2>
                            <p>
                                We use minimal essential cookies to maintain your shopping cart across page reloads and track fulfillment orders. You may configure your browser to reject cookies, though some features like persistent shopping carts may be limited.
                            </p>
                        </section>

                        <section>
                            <h2 className="text-base font-bold text-slate-900 mb-2">
                                5. California (CCPA / CPRA) &amp; U.S. State Privacy Rights
                            </h2>
                            <p className="mb-2">
                                Residents of California, Virginia, Colorado, Connecticut, Texas, and other U.S. states with applicable privacy statutes hold specific rights regarding their personal information:
                            </p>
                            <ul className="list-disc list-inside space-y-1.5 pl-2">
                                <li><strong>Right to Know &amp; Access:</strong> Request disclosure of the categories and specific pieces of personal data collected about you.</li>
                                <li><strong>Right to Delete &amp; Correct:</strong> Request permanent deletion or correction of stored order/contact records, subject to statutory tax and fraud-prevention retention requirements.</li>
                                <li><strong>Right to Opt-Out of Sale/Sharing:</strong> GumShop.online <strong>does not sell</strong> or rent personal information to third-party data brokers for monetary or cross-context behavioral advertising consideration.</li>
                                <li><strong>Non-Discrimination:</strong> We never deny service, charge different prices, or reduce quality when you exercise your U.S. privacy rights.</li>
                            </ul>
                        </section>

                        <section className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                            <h3 className="font-bold text-slate-900 flex items-center gap-2">
                                <Mail size={16} className="text-brand-500" />
                                <span>Questions or Data Requests?</span>
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                                For inquiries or to request deletion of your order records, please email our Data Protection team at{' '}
                                <a href="mailto:privacy@gumshop.online" className="text-brand-600 font-bold hover:underline">
                                    privacy@gumshop.online
                                </a>.
                            </p>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
}
