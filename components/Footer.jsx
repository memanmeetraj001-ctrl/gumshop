'use client'
import React, { useState } from 'react';
import Link from 'next/link';
import { Zap, ShieldCheck, Truck, Lock, ArrowRight, Heart, Store } from 'lucide-react';
import toast from 'react-hot-toast';

export default function Footer() {
    const [email, setEmail] = useState('');

    const handleSubscribe = (e) => {
        e.preventDefault();
        if (email.trim()) {
            toast.success('Welcome to the VIP Club! Use code VIP15 for 15% off 🎉');
            setEmail('');
        }
    };

    return (
        <footer className="bg-brand-500 text-white border-t border-brand-600 text-xs">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-10">
                
                {/* Newsletter Box */}
                <div className="bg-black/15 border border-white/20 rounded-3xl p-6 sm:p-8 mb-12 flex flex-col md:flex-row items-center justify-between gap-6">
                    <div className="max-w-md text-center md:text-left">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-950 bg-brand-yellow px-3 py-1 rounded-full">
                            VIP Club Perks
                        </span>
                        <h3 className="text-xl sm:text-2xl font-black text-white mt-2.5">
                            Unlock 15% Off Your First Order
                        </h3>
                        <p className="text-xs text-white/90 mt-1">
                            Get early access to flash deals, new viral product releases, and private discount codes.
                        </p>
                    </div>

                    <form onSubmit={handleSubscribe} className="w-full md:w-auto flex flex-col sm:flex-row gap-2 max-w-md">
                        <input
                            type="email"
                            placeholder="Enter your email address..."
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            className="px-4 py-3 bg-white border border-white/30 rounded-xl text-xs text-slate-900 placeholder-slate-400 outline-none focus:ring-2 focus:ring-brand-yellow transition w-full sm:w-72"
                        />
                        <button
                            type="submit"
                            className="px-6 py-3 bg-slate-950 hover:bg-slate-800 active:scale-98 text-white font-black text-xs rounded-xl shadow-md flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                        >
                            <span>Claim 15% Off</span>
                            <ArrowRight size={14} />
                        </button>
                    </form>
                </div>

                {/* Main Footer Links Columns */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                    
                    {/* Brand Column */}
                    <div className="col-span-2 md:col-span-1">
                        <Link prefetch={false} href="/" className="flex items-center gap-2 mb-3">
                            <div className="size-8 bg-brand-yellow rounded-xl flex items-center justify-center text-slate-950 shadow-xs">
                                <Zap size={16} className="fill-slate-950" />
                            </div>
                            <span className="text-base font-black text-white tracking-tight">
                                GUM<span className="text-brand-yellow">SHOP</span>
                            </span>
                        </Link>
                        <p className="text-white/90 text-xs leading-relaxed max-w-xs">
                            Curated viral gadgets, blasters, gifts, and modern lifestyle picks delivered with fast US (3–7d) &amp; tracked worldwide shipping.
                        </p>
                    </div>

                    {/* Shop Links */}
                    <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3">Shop Collections</h4>
                        <ul className="space-y-2 text-white/90">
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/#catalog" className="hover:text-brand-yellow transition">All Products</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/collections" className="hover:text-brand-yellow transition font-bold">✨ Curated Collections</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/collections/gel-blasters" className="hover:text-brand-yellow transition">Gel Blasters &amp; Tracers</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/collections/diy-squishy-toys" className="hover:text-brand-yellow transition">DIY Squishy Toys</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/collections/viral-tiktok-gifts" className="hover:text-brand-yellow transition">Viral TikTok Gifts</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/collections/free-shipping-deals" className="hover:text-brand-yellow transition">Free Shipping ($50+)</Link></li>
                            <li><Link prefetch={false} href="/track" className="hover:text-brand-yellow transition">Track Your Order</Link></li>
                        </ul>
                    </div>

                    {/* Customer Care */}
                    <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3">Customer Care</h4>
                        <ul className="space-y-2 text-white/90">
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/track" className="hover:text-brand-yellow transition flex items-center gap-1"><span>📦 Track Package</span></Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/contact" className="hover:text-brand-yellow transition">Contact &amp; Support Desk</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/policies/shipping" className="hover:text-brand-yellow transition">Shipping Policy</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/policies/refund" className="hover:text-brand-yellow transition">Refund &amp; Return Policy</Link></li>
                            <li><Link prefetch={false} href="/cart" className="hover:text-brand-yellow transition">Shopping Cart</Link></li>
                        </ul>
                    </div>

                    {/* Trust & Legal */}
                    <div>
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-white mb-3">Trust &amp; Legal</h4>
                        <ul className="space-y-2 text-white/90">
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/policies/privacy" className="hover:text-brand-yellow transition flex items-center gap-1.5"><ShieldCheck size={13} className="text-brand-yellow" /><span>Privacy Policy</span></Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/policies/terms" className="hover:text-brand-yellow transition flex items-center gap-1.5"><Lock size={13} className="text-brand-yellow" /><span>Terms of Service</span></Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/policies/refund" className="hover:text-brand-yellow transition">30-Day Money Back</Link></li>
                            <li className="border-b border-white/20 pb-1.5"><Link prefetch={false} href="/policies/shipping" className="hover:text-brand-yellow transition flex items-center gap-1.5"><Truck size={13} className="text-brand-yellow" /><span>US &amp; Worldwide Delivery</span></Link></li>
                            <li className="pt-1">
                                <Link prefetch={false} href="/login" 
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-white/85 hover:text-brand-yellow transition"
                                >
                                    <Store size={12} />
                                    <span>Store Owner HQ</span>
                                </Link>
                            </li>
                        </ul>
                    </div>

                </div>
            </div>

            {/* Bottom Solid Black Copyright & Payment Bar */}
            <div className="bg-black text-neutral-400 py-5 px-4 sm:px-6 lg:px-8 border-t border-white/10">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-[11px]">
                    <p className="text-neutral-400">© {new Date().getFullYear()} GumShop Super Store. All rights reserved.</p>
                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-neutral-300">
                        <Link prefetch={false} href="/policies/privacy" className="hover:text-white transition">Privacy Policy</Link>
                        <span>•</span>
                        <Link prefetch={false} href="/policies/terms" className="hover:text-white transition">Terms of Service</Link>
                        <span>•</span>
                        <Link prefetch={false} href="/policies/refund" className="hover:text-white transition">Refund Policy</Link>
                        <span>•</span>
                        <Link prefetch={false} href="/policies/shipping" className="hover:text-white transition">Shipping Policy</Link>
                        <span>•</span>
                        <Link prefetch={false} href="/contact" className="hover:text-white transition">Contact Us</Link>
                    </div>
                    <div className="flex items-center gap-1 text-neutral-400">
                        <span>Engineered with</span>
                        <Heart size={12} className="text-brand-400 fill-brand-400" />
                    </div>
                </div>
            </div>
        </footer>
    );
}