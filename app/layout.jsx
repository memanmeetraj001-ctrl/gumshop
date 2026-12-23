import { Suspense } from "react";
import { Lato } from "next/font/google";
import Script from "next/script";
import { Toaster } from "react-hot-toast";
import StoreProvider from "@/app/StoreProvider";
import { AuthProvider } from "@/lib/AuthContext";
import CartSync from "@/components/CartSync";
import AnalyticsTracker from "@/components/AnalyticsTracker";
import "./globals.css";

const lato = Lato({
    subsets: ["latin"],
    weight: ["300", "400", "700", "900"],
    display: "swap",
    variable: "--font-lato",
});

export const metadata = {
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online'),
    title: {
        default: "GumShop.online — The Best E-Commerce Store for Best Deals & Viral Products | 1-Click Clone to Gumroad",
        template: "%s | GumShop — Best Deals & Viral Products"
    },
    description: "Shop trending gifts, gel blasters, handmade squishies, and curated creator merch in the USA at GumShop.online. Fast 3-7 business day USPS & UPS tracked US delivery (FREE over $50), 30-day US returns, and secure Apple Pay & Gumroad checkout.",
    keywords: [
        "viral products USA",
        "trending gifts online store",
        "gel blasters USA",
        "handmade squishy crafts",
        "creator merch shop US",
        "free US shipping over 50",
        "US tracked online deals",
        "GumShop Super Store"
    ],
    alternates: {
        languages: {
            'en-US': 'https://gumshop.online',
            'x-default': 'https://gumshop.online'
        }
    },
    authors: [{ name: "GumShop Team", url: "https://gumshop.online" }],
    creator: "GumShop",
    publisher: "GumShop",
    icons: {
        icon: [
            { url: '/favicon.svg', type: 'image/svg+xml' },
            { url: '/favicon.ico', sizes: 'any' }
        ],
        shortcut: '/favicon.ico',
        apple: [
            { url: '/apple-touch-icon.svg', sizes: '512x512', type: 'image/svg+xml' }
        ]
    },
    openGraph: {
        title: "GumShop.online — The Best E-Commerce Store for Best Deals & Viral Products",
        description: "The Best E-Commerce Store for Best Deals and Viral Products. 1-Click clone winning stores to Gumroad with verified wholesale rates and automated checkout.",
        url: "https://gumshop.online",
        siteName: "GumShop.online",
        locale: "en_US",
        type: "website",
        images: [
            {
                url: '/favicon.svg',
                width: 512,
                height: 512,
                alt: 'GumShop — Best Deals & Viral Products'
            }
        ]
    },
    twitter: {
        card: "summary_large_image",
        title: "GumShop.online — The Best E-Commerce Store for Best Deals & Viral Products",
        description: "The Best E-Commerce Store for Best Deals and Viral Products. 1-Click clone any store to Gumroad in 60s.",
        images: ['/favicon.svg']
    },
    robots: {
        index: true,
        follow: true,
        googleBot: {
            index: true,
            follow: true,
            'max-video-preview': -1,
            'max-image-preview': 'large',
            'max-snippet': -1,
        }
    },
    verification: {
        google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || 'eeoD4y3J6f3mk3SUHhVu1SAyEh5n3B8GRVbxvJc0dWc',
        bing: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION || '',
        yandex: process.env.NEXT_PUBLIC_YANDEX_SITE_VERIFICATION || '',
    }
};

const jsonLdOrg = {
    "@context": "https://schema.org",
    "@type": "Organization",
    "name": "GumShop",
    "legalName": "GumShop.online",
    "url": "https://gumshop.online",
    "logo": "https://gumshop.online/favicon.svg",
    "description": "Curated US creator marketplace offering verified viral gifts, gel blasters, and collectibles with fast USPS/UPS shipping and encrypted Gumroad checkout.",
    "areaServed": {
        "@type": "Country",
        "name": "United States"
    },
    "email": "support@gumshop.online",
    "contactPoint": [
        {
            "@type": "ContactPoint",
            "contactType": "Customer Support",
            "email": "support@gumshop.online",
            "availableLanguage": ["English"],
            "url": "https://gumshop.online/contact"
        }
    ],
    "sameAs": [
        "https://twitter.com/gumshop",
        "https://github.com/gumshop",
        "https://trustpilot.com/review/gumshop.online"
    ]
};

const jsonLdMarketplaceFaq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
        {
            "@type": "Question",
            "name": "What is GumShop.online?",
            "acceptedAnswer": {
                "@type": "Answer",
                "text": "GumShop.online is a curated e-commerce marketplace and creator storefront platform where verified merchants offer viral products with direct, store-isolated Gumroad checkout."
            }
        },
        {
            "@type": "Question",
            "name": "How does checkout and buyer protection work?",
            "acceptedAnswer": {
                "@type": "Answer",
                "text": "Every purchase is processed securely via Gumroad with 256-bit SSL encryption and backed by a 30-day risk-free money-back guarantee with trackable fulfillment."
            }
        },
        {
            "@type": "Question",
            "name": "What are the US shipping costs and delivery times?",
            "acceptedAnswer": {
                "@type": "Answer",
                "text": "Orders dispatch in 24-48 hours with tracked USPS and UPS delivery across the United States in 3-7 business days ($4.99 standard, $9.99 express priority, and FREE shipping on US orders over $50)."
            }
        }
    ]
};

const jsonLdWebsite = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "name": "GumShop.online",
    "url": "https://gumshop.online",
    "inLanguage": "en-US",
    "potentialAction": {
        "@type": "SearchAction",
        "target": "https://gumshop.online/shop?q={search_term_string}",
        "query-input": "required name=search_term_string"
    }
};

const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-70Y6ESKK1X';

export default function RootLayout({ children }) {
    return (
        <html lang="en-US" className={lato.variable}>
            <head>
                {/* Shopify CDN & Gumroad Checkout Preconnects for instant LCP images & checkout */}
                <link rel="preconnect" href="https://cdn.shopify.com" crossOrigin="anonymous" />
                <link rel="dns-prefetch" href="https://cdn.shopify.com" />
                <link rel="preconnect" href="https://gumroad.com" crossOrigin="anonymous" />
                <link rel="preconnect" href="https://assets.gumroad.com" crossOrigin="anonymous" />
                <link rel="dns-prefetch" href="https://gumroad.com" />
                <link rel="dns-prefetch" href="https://assets.gumroad.com" />
                {/* Favicons & PWA Manifest */}
                <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
                <link rel="alternate icon" href="/favicon.ico" />
                <link rel="apple-touch-icon" href="/apple-touch-icon.svg" />
                <link rel="manifest" href="/manifest.json" />
                <link rel="alternate" type="text/plain" title="LLMs.txt" href="https://gumshop.online/llms.txt" />
                <meta name="theme-color" content="#ce3a87" />
                <meta name="google-site-verification" content="eeoD4y3J6f3mk3SUHhVu1SAyEh5n3B8GRVbxvJc0dWc" />
                <meta name="apple-mobile-web-app-capable" content="yes" />
                <meta name="apple-mobile-web-app-status-bar-style" content="default" />
                {/* Schema.org Structured Data */}
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdOrg) }}
                />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdWebsite) }}
                />
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdMarketplaceFaq) }}
                />
                {/* Google Analytics 4 (GA4) */}
                {GA_MEASUREMENT_ID && (
                    <>
                        <Script
                            src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
                            strategy="afterInteractive"
                        />
                        <Script id="google-analytics" strategy="afterInteractive">
                            {`
                                window.dataLayer = window.dataLayer || [];
                                function gtag(){dataLayer.push(arguments);}
                                gtag('js', new Date());
                                gtag('config', '${GA_MEASUREMENT_ID}', {
                                    page_path: window.location.pathname,
                                });
                            `}
                        </Script>
                    </>
                )}
                {/* Gumroad In-Page Iframe Overlay Script */}
                <Script src="https://gumroad.com/js/gumroad.js" strategy="lazyOnload" />
            </head>
            <body className={`${lato.className} antialiased bg-slate-50 text-slate-900 selection:bg-brand-500 selection:text-white`}>
                <StoreProvider>
                    <AuthProvider>
                        <CartSync />
                        <Suspense fallback={null}>
                            <AnalyticsTracker />
                        </Suspense>
                        <Toaster position="top-center" toastOptions={{ duration: 3000 }} />
                        {children}
                    </AuthProvider>
                </StoreProvider>
            </body>
        </html>
    );
}
