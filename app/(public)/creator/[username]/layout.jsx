import { safeJsonLd } from '@/lib/sanitize';
import { cache } from 'react';
import { getStoreBySlug } from '@/lib/db/stores.js';

export const dynamic = 'force-dynamic';
export const revalidate = 300;

const getCachedStore = cache(async (slug) => {
    return await getStoreBySlug(slug);
});

export default async function CreatorLayout({ children, params }) {
    const { username } = await params;
    const store = await getCachedStore(username);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://gumshop.online';

    let jsonLdSchemas = [];

    if (store) {
        const creatorUrl = `${baseUrl}/creator/${encodeURIComponent(username)}`;

        // 1. schema.org/ProfilePage
        const profileSchema = {
            "@context": "https://schema.org",
            "@type": "ProfilePage",
            "dateCreated": store.createdAt || new Date().toISOString(),
            "mainEntity": {
                "@type": "Organization",
                "name": store.name,
                "url": creatorUrl,
                "description": store.description || `Official creator page for ${store.name}`,
                "image": store.logo_url || store.avatar || `${baseUrl}/favicon.svg`
            }
        };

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
                    "name": `${store.name} (Creator Bio)`,
                    "item": creatorUrl
                }
            ]
        };

        jsonLdSchemas = [profileSchema, breadcrumbSchema];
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
            {children}
        </>
    );
}
