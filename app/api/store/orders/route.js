import { NextResponse } from 'next/server';
import { getServerOrdersByStore, getAllOrders, getServerOrder, updateOrder, saveServerOrder, deleteServerOrder, deleteUnpaidServerOrders } from '@/lib/db/orders';
import { validateAdminRequest, requireAdmin } from '@/lib/serverAuth';
import { clearDbCache } from '@/lib/db/client';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

const NO_CACHE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0'
};

export async function GET(req) {
    try {
        const url = new URL(req.url);
        const storeKey = url.searchParams.get('storeId') || url.searchParams.get('store') || url.searchParams.get('slug') || '';
        const orderId = url.searchParams.get('id') || url.searchParams.get('orderId') || url.searchParams.get('tracking') || '';
        const isAuth = await validateAdminRequest(req);

        clearDbCache();
        if (orderId && !isAuth) {
            const order = await getServerOrder(orderId, storeKey);
            if (!order) {
                return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404, headers: NO_CACHE_HEADERS });
            }
            const publicOrder = {
                id: order.id || order.orderId,
                orderId: order.orderId || order.id,
                trackingNumber: order.trackingNumber || null,
                carrier: order.carrier || null,
                status: order.status || 'pending',
                isPaid: Boolean(order.isPaid),
                paymentStatus: order.paymentStatus || (order.isPaid ? 'PAID' : 'PENDING'),
                total: Number(order.total || 0),
                currency: order.currency || 'USD',
                items: order.items || order.orderItems || [],
                orderItems: order.orderItems || [],
                storeId: order.storeId || '',
                createdAt: order.createdAt || null
            };
            return NextResponse.json({ success: true, order: publicOrder }, { headers: NO_CACHE_HEADERS });
        }

        if (!isAuth) {
            return NextResponse.json({ success: false, error: 'Unauthorized. Admin authentication required.' }, { status: 401, headers: NO_CACHE_HEADERS });
        }

        const orders = storeKey ? await getServerOrdersByStore(storeKey) : await getAllOrders();
        
        return NextResponse.json({
            success: true,
            count: orders.length,
            orders
        }, { headers: NO_CACHE_HEADERS });
    } catch (err) {
        console.error('Error fetching store orders:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function POST(req) {
    try {
        const isAuth = await validateAdminRequest(req);
        const body = await req.json().catch(() => ({}));
        const order = body.order || body;
        const orderId = order.id || order.orderId || order.orderSessionId || `ord_${Date.now()}`;

        if (!order || typeof order !== 'object') {
            return NextResponse.json({ success: false, error: 'Invalid order data' }, { status: 400 });
        }

        // Unauthenticated visitors may only record unpaid leads / checkout-started intents
        const isLead = order.status === 'lead' && Number(order.total || 0) === 0;
        const safeOrder = isAuth ? order : {
            ...order,
            isPaid: false,
            paymentStatus: isLead ? 'LEAD' : 'CHECKOUT_STARTED',
            status: isLead ? 'lead' : 'pending'
        };

        const normalizedOrder = {
            ...safeOrder,
            id: orderId,
            updatedAt: new Date().toISOString()
        };

        await saveServerOrder(orderId, normalizedOrder);

        return NextResponse.json({
            success: true,
            order: normalizedOrder
        });
    } catch (err) {
        console.error('Error saving store order:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}

export async function PATCH(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const body = await req.json().catch(() => ({}));
        const id = body?.id || body?.orderId;
        if (!id) {
            return NextResponse.json({ success: false, error: 'Order id is required' }, { status: 400, headers: NO_CACHE_HEADERS });
        }
        const updates = body.updates || { ...body };
        delete updates.id;
        const updated = await updateOrder(id, updates);
        return NextResponse.json({ success: true, order: updated }, { headers: NO_CACHE_HEADERS });
    } catch (err) {
        console.error('Error updating store order:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500, headers: NO_CACHE_HEADERS });
    }
}

export async function DELETE(req) {
    try {
        const unauth = await requireAdmin(req);
        if (unauth) return unauth;
        const url = new URL(req.url);
        const id = url.searchParams.get('id') || '';
        const store = url.searchParams.get('store') || url.searchParams.get('storeId') || '';
        const clearUnpaid = url.searchParams.get('clearUnpaid') === 'true';

        clearDbCache();
        if (clearUnpaid) {
            const res = await deleteUnpaidServerOrders(store);
            return NextResponse.json({
                success: true,
                message: `Purged ${res.deletedCount || 0} unpaid/test orders.`,
                deletedCount: res.deletedCount || 0
            }, { headers: NO_CACHE_HEADERS });
        }

        if (!id) {
            return NextResponse.json({ success: false, error: 'Order id is required' }, { status: 400, headers: NO_CACHE_HEADERS });
        }

        await deleteServerOrder(id, store);
        return NextResponse.json({
            success: true,
            message: `Order ${id} deleted successfully.`,
            orderId: id
        }, { headers: NO_CACHE_HEADERS });
    } catch (err) {
        console.error('Error deleting store order:', err);
        return NextResponse.json({ success: false, error: err.message }, { status: 500 });
    }
}
