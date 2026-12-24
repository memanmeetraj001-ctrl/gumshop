'use client';

import React, { useState, useEffect } from 'react';
import { Share2, Check, Copy, MessageCircle, Twitter, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';

export default function ProductShare({ product }) {
    const [copied, setCopied] = useState(false);
    const [unlocked, setUnlocked] = useState(false);
    const [origin, setOrigin] = useState('https://gumshop.online');

    useEffect(() => {
        if (typeof window === 'undefined') return;
        setOrigin(window.location.origin);
        try {
            if (sessionStorage.getItem('active_coupon')?.toUpperCase() === 'SAVE25') {
                setUnlocked(true);
            }
        } catch {}

        const onCouponEvent = (e) => {
            if (String(e?.detail?.code || '').toUpperCase() === 'SAVE25') {
                setUnlocked(true);
            }
        };
        window.addEventListener('gumshop_coupon_applied', onCouponEvent);
        return () => window.removeEventListener('gumshop_coupon_applied', onCouponEvent);
    }, []);

    if (!product) return null;

    const productName = product.name || 'Product';
    const price = product.price ? `$${Number(product.price).toFixed(2)}` : '';
    const rawPath = `/product/${encodeURIComponent(product.id || '')}`;
    const shareUrl = `${origin}${rawPath}?utm_source=share&utm_medium=referral&coupon=SAVE25`;
    const shareText = `Check out ${productName}${price ? ` (${price})` : ''} on GumShop — get 25% OFF with code SAVE25!`;
    const imageUrl = product.image || (Array.isArray(product.images) && product.images[0]) || '';

    const unlockShareReward = (channel) => {
        if (typeof window !== 'undefined') {
            try {
                const prev = sessionStorage.getItem('active_coupon')?.toUpperCase();
                sessionStorage.setItem('active_coupon', 'SAVE25');
                window.dispatchEvent(
                    new CustomEvent('gumshop_coupon_applied', {
                        detail: { code: 'SAVE25', discount: 25, source: channel }
                    })
                );
                if (prev !== 'SAVE25') {
                    toast.success('Shared! 25% OFF code SAVE25 unlocked for your order 🎉');
                }
            } catch {}
        }
        setUnlocked(true);
    };

    const handleCopy = async () => {
        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareUrl);
                setCopied(true);
                unlockShareReward('copy');
                setTimeout(() => setCopied(false), 2500);
                return;
            }
        } catch {}
        window.prompt('Copy product link:', shareUrl);
        unlockShareReward('copy');
    };

    const handleNativeShare = async () => {
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({
                    title: productName,
                    text: shareText,
                    url: shareUrl,
                });
                unlockShareReward('native');
                return;
            } catch (err) {
                // User cancelled or share failed, fallback to copy
                if (err.name !== 'AbortError') handleCopy();
            }
        } else {
            handleCopy();
        }
    };

    const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`;
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`;
    const pinterestUrl = `https://pinterest.com/pin/create/button/?url=${encodeURIComponent(shareUrl)}&media=${encodeURIComponent(imageUrl)}&description=${encodeURIComponent(shareText)}`;

    return (
        <div className="mt-6 pt-5 border-t border-gray-100">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <Share2 className="w-3.5 h-3.5 text-gray-400" />
                    {unlocked ? '25% OFF Unlocked (SAVE25)' : 'Share & Unlock 25% OFF'}
                </span>
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                    unlocked
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-brand-50 text-brand-600 border border-brand-200/70'
                }`}>
                    <Sparkles className="w-3 h-3" />
                    {unlocked ? 'Code SAVE25 Active at Checkout ✓' : 'Unlock SAVE25 (25% OFF)'}
                </span>
            </div>

            {unlocked && (
                <div className="mb-3 px-3 py-2 rounded-xl bg-emerald-50/80 border border-emerald-200 text-[11px] font-semibold text-emerald-800">
                    🎁 Promo code <span className="font-mono font-black">SAVE25</span> is unlocked and will auto-apply in your Cart &amp; Checkout.
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
                {/* Native / Mobile Share */}
                <button
                    onClick={handleNativeShare}
                    type="button"
                    title="Share product link"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-700 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg transition-colors cursor-pointer"
                >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                </button>

                {/* WhatsApp */}
                <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => unlockShareReward('whatsapp')}
                    title="Share on WhatsApp"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-brand-600 bg-brand-50 hover:bg-brand-100 border border-brand-200/60 rounded-lg transition-colors"
                >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                </a>

                {/* Pinterest */}
                <a
                    href={pinterestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => unlockShareReward('pinterest')}
                    title="Save to Pinterest"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200/60 rounded-lg transition-colors"
                >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                        <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z" />
                    </svg>
                    Pin It
                </a>

                {/* X / Twitter */}
                <a
                    href={twitterUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => unlockShareReward('x')}
                    title="Share on X"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-800 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-lg transition-colors"
                >
                    <Twitter className="w-3.5 h-3.5" />
                    Post
                </a>

                {/* Copy Link */}
                <button
                    onClick={handleCopy}
                    type="button"
                    title="Copy product link"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors cursor-pointer"
                >
                    {copied ? (
                        <>
                            <Check className="w-3.5 h-3.5 text-brand-500" />
                            <span className="text-brand-500 font-semibold">Copied!</span>
                        </>
                    ) : (
                        <>
                            <Copy className="w-3.5 h-3.5 text-gray-400" />
                            Copy Link
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
