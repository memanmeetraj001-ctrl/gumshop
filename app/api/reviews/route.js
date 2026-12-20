import { NextResponse } from 'next/server';
import { getOrderById } from '@/lib/db/orders';
import { getProductById, updateProduct } from '@/lib/db/products';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req) {
    try {
        const body = await req.json().catch(() => ({}));
        const orderId = String(body.orderId || '').trim();
        const productId = String(body.productId || '').trim();
        const rating = Math.min(5, Math.max(1, Math.round(Number(body.rating) || 5)));
        const comment = String(body.review || body.comment || '').trim().slice(0, 800);
        const author = String(body.author || body.name || 'Verified Buyer').trim().slice(0, 60) || 'Verified Buyer';

        if (!orderId || !productId || comment.length < 3) {
            return NextResponse.json(
                { success: false, error: 'Valid orderId, productId, and review (3+ characters) are required.' },
                { status: 400 }
            );
        }

        const order = await getOrderById(orderId).catch(() => null);
        if (!order || (!order.isPaid && order.paymentStatus !== 'PAID')) {
            return NextResponse.json(
                { success: false, error: 'Reviews can only be submitted for verified paid orders.' },
                { status: 403 }
            );
        }

        const product = await getProductById(productId, { bypassCache: true }).catch(() => null);
        if (!product) {
            return NextResponse.json({ success: false, error: 'Product not found.' }, { status: 404 });
        }

        const existingReviews = Array.isArray(product.reviews) ? product.reviews : [];
        if (existingReviews.some(r => r?.orderId && String(r.orderId) === orderId)) {
            return NextResponse.json(
                { success: true, alreadySubmitted: true, discountCode: 'SAVE10' }
            );
        }

        const newReview = {
            id: `rev_${Date.now()}`,
            orderId,
            rating,
            comment,
            review: comment,
            text: comment,
            author,
            name: author,
            badge: 'Verified Buyer',
            createdAt: new Date().toISOString()
        };

        await updateProduct(product.id, { reviews: [newReview, ...existingReviews] });

        return NextResponse.json({
            success: true,
            review: newReview,
            discountCode: 'SAVE10'
        });
    } catch (err) {
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
