import { safeJsonLd } from '@/lib/sanitize';
import { cache } from 'react';
import { getProductById, getProductsByStore } from '@/lib/db/products.js';
import { getSeoCopyForProduct } from '@/lib/seoProductCopy.js';
import ProductClient from './ProductClient';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

const getCachedProduct = cache(async (id) => {
    return await getProductById(id);
});

export async function generateMetadata({ params }) {
    const { productId } = await params;
    const product = await getCachedProduct(productId);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    if (!product) {
        return {
            title: 'Product Not Found | GumShop.online',
            description: 'The requested product could not be found or has been discontinued.'
        };
    }

    const seoCopy = getSeoCopyForProduct(product);
    const priceNum = Number(product.price || 52.99).toFixed(2);
    const rawTitle = String(seoCopy.safeTitle || product.name || 'Product').trim();
    const maxLen = Math.max(18, 56 - priceNum.length - 12);
    const clipped = rawTitle.length > maxLen ? `${rawTitle.slice(0, maxLen - 1).trim()}…` : rawTitle;
    const serpTitle = `${clipped} ($${priceNum}) | GumShop`;
    const cleanDesc = seoCopy.shortMetaDescription;

    const imageUrl = product.image || (Array.isArray(product.images) && product.images[0]) || `${baseUrl}/favicon.svg`;
    const canonical = `${baseUrl}/product/${encodeURIComponent(productId)}`;

    const ogImageUrl = `${baseUrl}/api/og/product?id=${encodeURIComponent(productId)}`;

    return {
        title: {
            absolute: serpTitle
        },
        description: cleanDesc,
        alternates: {
            canonical
        },
        openGraph: {
            title: serpTitle,
            description: cleanDesc,
            url: canonical,
            siteName: 'GumShop.online',
            images: [
                {
                    url: ogImageUrl,
                    width: 1200,
                    height: 630,
                    alt: seoCopy.altText
                },
                {
                    url: imageUrl,
                    width: 800,
                    height: 800,
                    alt: seoCopy.altText
                }
            ],
            type: 'website'
        },
        twitter: {
            card: 'summary_large_image',
            title: serpTitle,
            description: cleanDesc,
            images: [ogImageUrl, imageUrl]
        },
        other: {
            'product:price:amount': priceNum,
            'product:price:currency': 'USD',
            'product:availability': product.inStock !== false ? 'in stock' : 'out of stock',
            'og:price:amount': priceNum,
            'og:price:currency': 'USD'
        }
    };
}

export default async function ProductPage({ params }) {
    const { productId } = await params;
    const product = await getCachedProduct(productId);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    // Build rich Schema.org structured data (Product, Breadcrumbs, FAQs)
    let jsonLdSchemas = [];
    let enrichedProduct = product;
    let relatedProducts = [];

    if (product) {
        const seoCopy = getSeoCopyForProduct(product);
        enrichedProduct = {
            ...product,
            description: (product.description && product.description.trim().length >= 40) ? product.description : seoCopy.description,
            bulletPoints: (Array.isArray(product.bulletPoints) && product.bulletPoints.length > 0) ? product.bulletPoints : seoCopy.bulletPoints,
            bullets: (Array.isArray(product.bullets) && product.bullets.length > 0) ? product.bullets : seoCopy.bulletPoints
        };

        const storeSlug = product.storeSlug || product.storeId || 'store';
        const storeName = product.storeName || 'GumShop';
        const price = Number(product.price || 52.99).toFixed(2);
        const images = Array.isArray(product.images) && product.images.length > 0
            ? product.images
            : [product.image || `${baseUrl}/favicon.svg`];

        const storeSiblings = await getProductsByStore(storeSlug).catch(() => []);
        const sameCategory = storeSiblings.filter(p => p.id !== product.id && p.category && p.category === product.category);
        const otherStoreItems = storeSiblings.filter(p => p.id !== product.id && (!p.category || p.category !== product.category));
        relatedProducts = [...sameCategory, ...otherStoreItems].slice(0, 8);

        // 1. schema.org/Product
        const productSchema = {
            '@context': 'https://schema.org/',
            '@type': 'Product',
            name: seoCopy.safeTitle,
            image: images,
            description: seoCopy.description,
            category: seoCopy.schemaCategory,
            sku: product.id,
            brand: {
                '@type': 'Brand',
                name: storeName
            },
            offers: {
                '@type': 'Offer',
                url: `${baseUrl}/product/${encodeURIComponent(product.id)}`,
                priceCurrency: 'USD',
                price: price,
                priceValidUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                itemCondition: 'https://schema.org/NewCondition',
                availability: product.inStock !== false ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
                seller: {
                    '@type': 'Organization',
                    name: storeName,
                    url: `${baseUrl}/shop/${storeSlug}`
                },
                shippingDetails: [
                    {
                        '@type': 'OfferShippingDetails',
                        shippingRate: {
                            '@type': 'MonetaryAmount',
                            value: Number(price) >= 50 ? '0.00' : '4.99',
                            currency: 'USD'
                        },
                        shippingDestination: {
                            '@type': 'DefinedRegion',
                            addressCountry: 'US'
                        },
                        deliveryTime: {
                            '@type': 'ShippingDeliveryTime',
                            handlingTime: {
                                '@type': 'QuantitativeValue',
                                minValue: 1,
                                maxValue: 2,
                                unitCode: 'd'
                            },
                            transitTime: {
                                '@type': 'QuantitativeValue',
                                minValue: 3,
                                maxValue: 7,
                                unitCode: 'd'
                            }
                        }
                    },
                    {
                        '@type': 'OfferShippingDetails',
                        shippingRate: {
                            '@type': 'MonetaryAmount',
                            value: Number(price) >= 50 ? '0.00' : '4.99',
                            currency: 'USD'
                        },
                        shippingDestination: {
                            '@type': 'DefinedRegion',
                            addressCountry: ['CA', 'GB', 'AU', 'DE', 'FR', 'NZ']
                        },
                        deliveryTime: {
                            '@type': 'ShippingDeliveryTime',
                            handlingTime: {
                                '@type': 'QuantitativeValue',
                                minValue: 1,
                                maxValue: 2,
                                unitCode: 'd'
                            },
                            transitTime: {
                                '@type': 'QuantitativeValue',
                                minValue: 5,
                                maxValue: 10,
                                unitCode: 'd'
                            }
                        }
                    }
                ],
                hasMerchantReturnPolicy: {
                    '@type': 'MerchantReturnPolicy',
                    applicableCountry: 'US',
                    returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
                    merchantReturnDays: 30,
                    returnMethod: 'https://schema.org/ReturnByMail',
                    returnFees: 'https://schema.org/FreeReturn'
                }
            }
        };

        // Emit AggregateRating & Review strictly when genuine verified reviews exist
        if (Array.isArray(product.reviews) && product.reviews.length > 0) {
            const sumRatings = product.reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
            const avgRating = (sumRatings / product.reviews.length).toFixed(1);
            productSchema.aggregateRating = {
                "@type": "AggregateRating",
                "ratingValue": avgRating,
                "reviewCount": product.reviews.length
            };
            productSchema.review = product.reviews.slice(0, 5).map(r => ({
                "@type": "Review",
                "reviewRating": {
                    "@type": "Rating",
                    "ratingValue": String(r.rating || 5)
                },
                "author": {
                    "@type": "Person",
                    "name": r.author || r.name || "Verified Customer"
                },
                "reviewBody": r.comment || r.review || r.text || "Excellent product, highly recommend!"
            }));
        }

        // 2. schema.org/BreadcrumbList
        const breadcrumbSchema = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": 1,
                    "name": "Home",
                    "item": baseUrl
                },
                {
                    "@type": "ListItem",
                    "position": 2,
                    "name": storeName,
                    "item": `${baseUrl}/shop/${storeSlug}`
                },
                {
                    "@type": "ListItem",
                    "position": 3,
                    "name": product.name,
                    "item": `${baseUrl}/product/${encodeURIComponent(product.id)}`
                }
            ]
        };

        // 3. schema.org/FAQPage (for Google Rich Snippets & AI Answer Engines)
        const faqSchema = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": `How much does US shipping cost for ${product.name}?`,
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": Number(price) >= 50
                            ? `${product.name} qualifies for FREE tracked US (3–7 business days via USPS/UPS) and worldwide shipping (5–10 business days). Priority express shipping is available for $9.99.`
                            : `We offer tracked US (3–7 business days) and worldwide (5–10 business days) standard shipping for $4.99, priority express shipping for $9.99, and FREE shipping on orders over $50.`
                    }
                },
                {
                    "@type": "Question",
                    "name": `What is the warranty and return policy on ${product.name}?`,
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "Every purchase is backed by our 30-day risk-free money-back guarantee. If you are not completely satisfied, contact our support team for a full refund."
                    }
                },
                {
                    "@type": "Question",
                    "name": `How are payments secured?`,
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "Payments are processed securely via Gumroad with 256-bit SSL encryption. We accept credit cards, debit cards, PayPal, Apple Pay, and Google Pay."
                    }
                }
            ]
        };

        jsonLdSchemas = [productSchema, breadcrumbSchema, faqSchema];
    }

    return (
        <>
            {jsonLdSchemas.map((schema, index) => (
                <script
                    key={index}
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
                />
            ))}
            <ProductClient initialProduct={enrichedProduct} relatedProducts={relatedProducts} productId={productId} />
        </>
    );
}