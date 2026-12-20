import { NextResponse } from 'next/server';
import { getServerGumroadToken } from '@/lib/serverVault';
import { getProduct } from '@/lib/firebaseDb';
import { saveServerOrder } from '@/lib/db/orders';
import { getCouponByCode } from '@/lib/db/coupons';
import { PaymentStatus, OrderStatus, FulfillmentStatus, ShipmentStatus } from '@/lib/paymentStatus';

/**
 * ⚡ GumShop.online Dynamic Gumroad Checkout API
 * Enforces price integrity, logs pending checkout session (NEVER marked PAID),
 * and generates official Gumroad checkout permalink.
 */
export async function POST(req) {
    try {
        const body = await req.json().catch(() => ({}));
        const { 
            storeId = 'store_default', 
            storeName = 'GumShop Store',
            storeSlug = '',
            items = [], 
            shippingFee = 0, 
            rushFee = 0,
            discountAmount = 0,
            couponCode = '',
            customer = {},
            gumroadProductUrl
        } = body;

        if (!items || items.length === 0) {
            return NextResponse.json({ error: 'Cart is empty' }, { status: 400 });
        }

        // 1. Price Integrity: Validate prices from database where product records exist
        const validatedItems = await Promise.all(items.map(async (item) => {
            let authoritativePrice = parseFloat(item.price || 0);
            let productGumroadUrl = item.gumroadUrl || '';

            if (item.productId || item.id) {
                try {
                    const cleanProductId = String(item.productId || item.id || '').split('__')[0];
                    const dbProduct = await getProduct(cleanProductId);
                    if (dbProduct && parseFloat(dbProduct.price) > 0) {
                        const baseRetail = parseFloat(dbProduct.price);
                        
                        // Check if item has a matched size/edition variant delta
                        let sizeDelta = 0;
                        const variantStr = String(item.selectedSize || item.variant || (item.productId || item.id || '').split('__')[1] || '').toLowerCase();

                        if (Array.isArray(dbProduct.variants) && dbProduct.variants.length > 0 && variantStr) {
                            const matchedVariant = dbProduct.variants.find(v => 
                                (item.selectedVariantId && String(v.id) === String(item.selectedVariantId)) ||
                                (item.sku && v.sku && String(v.sku).toLowerCase() === String(item.sku).toLowerCase()) ||
                                (v.name && variantStr.includes(v.name.toLowerCase())) ||
                                (v.name && v.name.toLowerCase().includes(variantStr))
                            );
                            if (matchedVariant) {
                                const baseV0Price = parseFloat(dbProduct.variants[0]?.price || 0);
                                const discountRatio = (baseV0Price > 0 && baseRetail > 0) ? (baseRetail / baseV0Price) : 1;
                                const rawVPrice = parseFloat(matchedVariant.price || 0);
                                if (matchedVariant.priceDelta !== undefined && matchedVariant.priceDelta !== null && !isNaN(parseFloat(matchedVariant.priceDelta))) {
                                    sizeDelta = Math.max(0, parseFloat(matchedVariant.priceDelta));
                                } else if (matchedVariant.effectivePrice && parseFloat(matchedVariant.effectivePrice) >= baseRetail) {
                                    sizeDelta = Math.max(0, Math.round((parseFloat(matchedVariant.effectivePrice) - baseRetail) * 100) / 100);
                                } else if (rawVPrice > baseV0Price && baseV0Price > 0) {
                                    const rawDiff = rawVPrice - baseV0Price;
                                    sizeDelta = (discountRatio < 0.999 && discountRatio > 0)
                                        ? Math.round(rawDiff * discountRatio * 100) / 100
                                        : Math.round(rawDiff * 100) / 100;
                                } else if (rawVPrice > 0 && (!baseV0Price || baseV0Price === 0)) {
                                    const vEffPrice = (discountRatio < 0.999 && discountRatio > 0)
                                        ? Math.round(rawVPrice * discountRatio * 100) / 100
                                        : rawVPrice;
                                    sizeDelta = Math.max(0, Math.round((vEffPrice - baseRetail) * 100) / 100);
                                }
                            }
                        } else if (Array.isArray(dbProduct.sizes) && variantStr) {
                            const matchedSize = dbProduct.sizes.find(s => 
                                s.name && (variantStr.includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(variantStr))
                            );
                            if (matchedSize && matchedSize.priceDelta) {
                                sizeDelta = parseFloat(matchedSize.priceDelta) || 0;
                            }
                        }

                        const variantBasePrice = baseRetail + sizeDelta;
                        const clientPrice = parseFloat(item.price || 0);

                        // Check if client price matches an authentic merchant-configured bundle
                        let isConfiguredBundle = false;
                        if (Array.isArray(dbProduct.customBundles) && dbProduct.customBundles.length > 0) {
                            isConfiguredBundle = dbProduct.customBundles.some(b => {
                                const bUnit = b.pricePerUnit 
                                    ? parseFloat(b.pricePerUnit) 
                                    : (b.totalPrice ? Number((parseFloat(b.totalPrice) / (b.qty || 1)).toFixed(2)) : null);
                                return bUnit !== null && Math.abs(bUnit - clientPrice) <= 0.05;
                            });
                        }

                        const isMultiPack = parseInt(item.quantity || 1) >= 2;
                        const minPackUnitPrice = Math.round(variantBasePrice * 0.70 * 100) / 100;
                        if (isConfiguredBundle || (isMultiPack && clientPrice >= minPackUnitPrice && clientPrice <= variantBasePrice * 1.5)) {
                            authoritativePrice = clientPrice;
                        } else {
                            authoritativePrice = variantBasePrice;
                        }

                        if (dbProduct.gumroadUrl) productGumroadUrl = dbProduct.gumroadUrl;
                    }
                } catch {}
            }

            return {
                ...item,
                price: authoritativePrice,
                gumroadUrl: productGumroadUrl
            };
        }));

        // Calculate dynamic subtotal & final price with rush fee double-counting defense
        const subtotal = validatedItems.reduce((sum, item) => sum + (item.price * parseInt(item.quantity || 1)), 0);

        const hasRushItem = validatedItems.some(item => 
            item.productId === 'addon_priority_rush_insurance' ||
            item.id === 'addon_priority_rush_insurance' ||
            (item.name && (item.name.toLowerCase().includes('priority rush') || item.name.toLowerCase().includes('rush processing')))
        );

        const parsedRushFee = Math.max(0, parseFloat(rushFee || 0));
        // If rush fee was passed in body AND not already represented as a line item, add it.
        // If rush fee was already in items, do not double-add it!
        const effectiveRushFee = hasRushItem ? 0 : parsedRushFee;
        const totalRushFee = hasRushItem 
            ? Math.max(0, validatedItems.find(i => i.productId === 'addon_priority_rush_insurance' || i.id === 'addon_priority_rush_insurance')?.price || parsedRushFee || 4.99)
            : parsedRushFee;

        const targetStoreKey = storeSlug || storeId || '';
        let validShippingFee = Math.max(0, parseFloat(shippingFee || 0));
        let validDiscount = 0;

        if (couponCode && String(couponCode).trim()) {
            const dbCoupon = await getCouponByCode(String(couponCode).trim(), targetStoreKey).catch(() => null);
            const isExpired = dbCoupon?.expiresAt && new Date(dbCoupon.expiresAt) < new Date();
            if (dbCoupon && dbCoupon.isActive !== false && !isExpired) {
                const discVal = parseFloat(dbCoupon.discountValue || dbCoupon.discount || 0);
                if (dbCoupon.type === 'shipping') {
                    validShippingFee = 0;
                } else if (dbCoupon.type === 'fixed' || dbCoupon.discountType === 'fixed') {
                    validDiscount = Math.min(Math.max(0, discVal), subtotal);
                } else if (discVal > 0 && discVal <= 100) {
                    validDiscount = Math.round(subtotal * (discVal / 100) * 100) / 100;
                }
            }
        }

        const calculatedTotal = subtotal + validShippingFee + effectiveRushFee - validDiscount;
        const finalTotal = Math.max(1.00, Math.round(calculatedTotal * 100) / 100);

        // Prepare line items summary
        let itemsSummary = validatedItems
            .map(i => `${i.quantity}x ${i.name}${i.variant ? ` (${i.variant})` : ''}`)
            .join(', ');

        if (effectiveRushFee > 0 && !hasRushItem) {
            itemsSummary = itemsSummary ? `${itemsSummary}, 1x ⚡ Priority Rush Processing` : '⚡ Priority Rush Processing';
        }

        const orderSessionId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

        // 2. Resolve Real Gumroad Product Permalink strictly from server-side product/store records
        let resolvedProductUrl = null;

        const itemWithLink = validatedItems.find(i => i.gumroadUrl && !String(i.gumroadUrl).includes('gumroad.com/l/gumshop-order'));
        if (itemWithLink?.gumroadUrl) {
            resolvedProductUrl = itemWithLink.gumroadUrl.startsWith('http') ? itemWithLink.gumroadUrl : `https://${itemWithLink.gumroadUrl}`;
        }

        if (!resolvedProductUrl && targetStoreKey) {
            try {
                const { serverGetStore } = await import('@/lib/serverDb');
                const dbStore = await serverGetStore(targetStoreKey);
                const sUrl = (dbStore?.gumroadProductUrl || dbStore?.gumroadUrl || '').trim();
                if (sUrl && !sUrl.includes('gumroad.com/l/gumshop-order') && !sUrl.includes('gumroad.com/l/gumshop-checkout')) {
                    resolvedProductUrl = sUrl.startsWith('http') ? sUrl : `https://${sUrl}`;
                }
            } catch {}
        }

        const serverToken = targetStoreKey ? await getServerGumroadToken(targetStoreKey) : '';
        if (!resolvedProductUrl && serverToken) {
            try {
                const prodRes = await fetch(`https://api.gumroad.com/v2/products?access_token=${encodeURIComponent(serverToken)}`, {
                    headers: { 'Accept': 'application/json' },
                    signal: AbortSignal.timeout(4000)
                });
                if (prodRes.ok) {
                    const prodData = await prodRes.json();
                    if (Array.isArray(prodData.products) && prodData.products.length > 0) {
                        const orderProduct = prodData.products.find(p => 
                            (p.name || '').toLowerCase().includes('order') || 
                            (p.name || '').toLowerCase().includes('checkout')
                        ) || prodData.products[0];

                        if (orderProduct?.short_url || orderProduct?.url) {
                            resolvedProductUrl = orderProduct.short_url || orderProduct.url;
                        }
                    }
                }
            } catch (err) {
                console.warn('Auto-discovery of Gumroad products notice:', err.message);
            }
        }

        // Check if store record in database has configured Gumroad URL
        if (!resolvedProductUrl && targetStoreKey) {
            try {
                const { serverGetStore } = await import('@/lib/serverDb');
                const dbStore = await serverGetStore(targetStoreKey);
                const sUrl = (dbStore?.gumroadProductUrl || dbStore?.gumroadUrl || '').trim();
                if (sUrl && !sUrl.includes('gumroad.com/l/gumshop-order') && !sUrl.includes('gumroad.com/l/gumshop-checkout')) {
                    resolvedProductUrl = sUrl.startsWith('http') ? sUrl : `https://${sUrl}`;
                }
            } catch {}
        }

        // Strictly isolated: NO universal fallback payment gateway. Store must connect its own Gumroad.
        if (!resolvedProductUrl) {
            return NextResponse.json({
                error: `Store "${storeName || targetStoreKey}" has not connected a Gumroad account. Connect Gumroad in Store Settings to enable checkout.`
            }, { status: 400 });
        }

        // 3. Log Checkout Initiation Session (PENDING / CHECKOUT_STARTED, NEVER PAID)
        try {
            const initialOrderSession = {
                id: orderSessionId,
                orderId: orderSessionId,
                storeId,
                storeSlug: (storeSlug || body.store || String(storeId).replace(/^store_/, '')).toLowerCase().trim(),
                storeName,
                total: finalTotal,
                subtotal: Math.round(subtotal * 100) / 100,
                shippingFee: Math.round(validShippingFee * 100) / 100,
                rushFee: Math.round(totalRushFee * 100) / 100,
                discountAmount: Math.round(validDiscount * 100) / 100,
                currency: 'USD',
                status: 'unpaid',
                paymentStatus: PaymentStatus.CHECKOUT_STARTED,
                orderStatus: OrderStatus.PENDING,
                fulfillmentStatus: FulfillmentStatus.UNFULFILLED,
                shipmentStatus: ShipmentStatus.NOT_AVAILABLE,
                isPaid: false,
                items: itemsSummary,
                orderItems: validatedItems.map(i => ({
                    productId: i.productId || i.id,
                    name: i.name,
                    price: i.price,
                    quantity: i.quantity || 1
                })),
                customer: {
                    email: customer.email || '',
                    name: customer.name || '',
                    shippingAddress: customer.address || 'Provided during Gumroad checkout'
                },
                couponCode: couponCode ? String(couponCode).toUpperCase() : null,
                attribution: body.attribution || body.utm || null,
                source: body.attribution?.source ? `${body.attribution.source}${body.attribution.medium ? ` / ${body.attribution.medium}` : ''}` : (body.source || 'Direct Storefront'),
                checkoutInitiatedAt: new Date().toISOString()
            };

            await saveServerOrder(orderSessionId, initialOrderSession);
        } catch (dbErr) {
            console.warn('Failed to log checkout initiation session:', dbErr.message);
        }

        // 4. Build Real Gumroad Checkout URL
        if (resolvedProductUrl) {
            try {
                const urlObj = new URL(resolvedProductUrl);
                urlObj.searchParams.set('wanted', 'true');
                urlObj.searchParams.set('price', finalTotal.toFixed(2));
                
                if (couponCode) {
                    urlObj.searchParams.set('offer_code', String(couponCode).toUpperCase().trim());
                }
                
                if (customer.email) {
                    urlObj.searchParams.set('email', customer.email);
                }
                urlObj.searchParams.set('order_id', orderSessionId);
                urlObj.searchParams.set('store_id', storeId || 'store_default');
                urlObj.searchParams.set('items', itemsSummary);

                if (customer.address) {
                    urlObj.searchParams.set('shipping_address', `${customer.address}, ${customer.city || ''} ${customer.postalCode || ''}, ${customer.country || ''}`);
                }

                // Configure post-purchase redirect URL anchored to canonical origin
                const reqHost = req.headers.get('host') || '';
                const baseOrigin = reqHost.startsWith('localhost:') ? `http://${reqHost}` : (process.env.NEXT_PUBLIC_SITE_URL || 'https://gumshop.online').replace(/\/+$/, '');
                const thankYouRedirect = `${baseOrigin}/thank-you?orderId=${encodeURIComponent(orderSessionId)}&store=${encodeURIComponent(storeId || 'store_default')}&total=${finalTotal.toFixed(2)}`;
                urlObj.searchParams.set('redirect_url', thankYouRedirect);

                return NextResponse.json({
                    success: true,
                    mode: 'gumroad',
                    directCheckout: false,
                    orderId: orderSessionId,
                    orderSessionId,
                    total: finalTotal,
                    checkoutUrl: urlObj.href,
                    pricing: {
                        subtotal: Math.round(subtotal * 100) / 100,
                        shippingFee: Math.round(validShippingFee * 100) / 100,
                        rushFee: Math.round(totalRushFee * 100) / 100,
                        discountAmount: Math.round(validDiscount * 100) / 100,
                        finalTotal: finalTotal,
                        currency: 'USD'
                    },
                    itemsSummary
                });
            } catch (urlErr) {
                console.warn('URL parsing notice:', urlErr.message);
                return NextResponse.json({
                    error: `Invalid product checkout URL configured for store "${storeName || targetStoreKey}". Please check your Gumroad configuration in Store Settings.`
                }, { status: 400 });
            }
        }

        // 5. If no valid Gumroad product is configured, do not bypass payment
        return NextResponse.json({
            success: false,
            requiresSetup: true,
            mode: 'unconfigured',
            directCheckout: false,
            orderSessionId,
            total: finalTotal,
            message: 'A Gumroad checkout link is required to collect live customer payments.',
            pricing: {
                subtotal: Math.round(subtotal * 100) / 100,
                shippingFee: Math.round(parseFloat(shippingFee || 0) * 100) / 100,
                rushFee: Math.round(totalRushFee * 100) / 100,
                discountAmount: Math.round(parseFloat(discountAmount || 0) * 100) / 100,
                finalTotal: finalTotal,
                currency: 'USD'
            },
            itemsSummary
        });

    } catch (error) {
        console.error('Dynamic checkout error:', error);
        return NextResponse.json({ 
            error: 'Failed to process checkout session' 
        }, { status: 500 });
    }
}
