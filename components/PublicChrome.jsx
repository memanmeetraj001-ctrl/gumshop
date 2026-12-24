'use client'
import { useState, useEffect } from "react";
import Banner from "@/components/Banner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CartDrawer from "@/components/CartDrawer";
import WishlistDrawer from "@/components/WishlistDrawer";
import { usePathname } from "next/navigation";

export default function PublicChrome({ children }) {
    const pathname = usePathname();
    const [cartOpen, setCartOpen] = useState(false);
    const [wishlistOpen, setWishlistOpen] = useState(false);

    // Auto-activate promo code when visitors land via a referral link (?coupon=SAVE25)
    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const rawCoupon = new URLSearchParams(window.location.search).get('coupon');
            if (rawCoupon && /^[A-Z0-9_-]{3,20}$/i.test(rawCoupon.trim())) {
                const cleanCode = rawCoupon.trim().toUpperCase();
                sessionStorage.setItem('active_coupon', cleanCode);
                window.dispatchEvent(new CustomEvent('gumshop_coupon_applied', { detail: { code: cleanCode } }));
            }
        } catch {}
    }, []);
    // Merchant storefronts under /shop/[username] must be 100% white-labeled!
    // They should NOT display GumShop SaaS navigation, SaaS pricing links, or SaaS banners.
    const isStorefront = pathname?.startsWith('/shop/') && pathname !== '/shop';
    const isCreatorBio = pathname?.startsWith('/creator/');
    const isLogin = pathname === '/login';
    const hideChrome = isStorefront || isLogin || isCreatorBio;

    return (
        <>
            {!hideChrome && <Banner />}
            {!hideChrome && <Navbar onOpenCart={() => setCartOpen(true)} onOpenWishlist={() => setWishlistOpen(true)} />}
            {children}
            {!hideChrome && <Footer />}
            {!hideChrome && <CartDrawer isOpen={cartOpen} onClose={() => setCartOpen(false)} />}
            {!hideChrome && <WishlistDrawer isOpen={wishlistOpen} onClose={() => setWishlistOpen(false)} onOpenCart={() => setCartOpen(true)} />}
        </>
    );
}
