'use client'
import { useState } from "react";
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
