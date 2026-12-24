'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import ProductCard from './ProductCard';

const CartDrawer = dynamic(() => import('./CartDrawer'), { ssr: false });

export default function CollectionGridClient({ products = [] }) {
    const [cartOpen, setCartOpen] = useState(false);

    return (
        <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {products.map((product, idx) => (
                    <ProductCard
                        key={product.id || idx}
                        product={product}
                        showShopName={true}
                        cardIndex={idx}
                        onOpenCart={() => setCartOpen(true)}
                    />
                ))}
            </div>
            <CartDrawer isOpen={cartOpen} onClose={() => setCartOpen(false)} products={products} />
        </>
    );
}
