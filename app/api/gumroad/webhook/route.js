import { NextResponse } from 'next/server';
import { PaymentStatus, OrderStatus, FulfillmentStatus, ShipmentStatus } from '@/lib/paymentStatus';
import { isSaleProcessed, markSaleProcessed, saveServerOrder, getServerOrder } from '@/lib/db/orders';
import { getServerGumroadToken } from '@/lib/serverVault';
import { timingSafeCompare } from '@/lib/serverAuth';

const WEBHOOK_HEADERS = {
    'Allow': 'GET, HEAD, POST, OPTIONS',
    'Cache-Control': 'no-store'
};

async function parseWebhookPayload(req) {
    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('application/json')) {
        return await req.json().catch(() => ({}));
    }
    if (contentType.includes('multipart/form-data')) {
        const formData = await req.formData().catch(() => new FormData());
        const out = {};
        for (const [key, value] of formData.entries()) {
            out[key] = value;
        }
        return out;
    }

    const rawText = await req.text().catch(() => '');
    if (!rawText) return {};
    if (rawText.trim().startsWith('{')) {
        try {
            return JSON.parse(rawText);
        } catch {}
    }

    const out = {};
    const params = new URLSearchParams(rawText);
    for (const [key, value] of params.entries()) {
        out[key] = value;
    }
    return out;
}

export async function GET() {
    return NextResponse.json(
        { ok: true, endpoint: '/api/gumroad/webhook', ready: true },
        { status: 200, headers: WEBHOOK_HEADERS }
    );
}

export async function HEAD() {
    return new NextResponse(null, { status: 200, headers: WEBHOOK_HEADERS });
}

export async function OPTIONS() {
    return new NextResponse(null, {
        status: 204,
        headers: {
            ...WEBHOOK_HEADERS,
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, x-gumroad-secret'
        }
    });
}

/**
 * Dispatches optional real-time sale alerts to Discord or Telegram (Zero Dependencies)
 */
async function dispatchSaleAlert(order) {
    const discordWebhook = process.env.DISCORD_SALES_WEBHOOK_URL;
    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    const tgChatId = process.env.TELEGRAM_CHAT_ID;

    // 1. Discord Webhook
    if (discordWebhook && discordWebhook.startsWith('http')) {
        try {
            const itemsList = Array.isArray(order.items) ? order.items : [];
            const firstItem = itemsList[0]?.name || itemsList[0]?.title || (typeof order.items === 'string' ? order.items : 'Product');
            const totalNum = Number(order.total || 0);
            const embed = {
                title: '🎉 New Sale Confirmed!',
                color: 0x10B981, // Emerald green
                fields: [
                    { name: 'Store', value: order.storeId || 'Default', inline: true },
                    { name: 'Total', value: `${totalNum.toFixed(2)} ${order.currency || 'USD'}`, inline: true },
                    { name: 'Buyer', value: order.customerEmail || 'Guest', inline: true },
                    { name: 'Items', value: `${firstItem} (Qty: ${itemsList.length || 1})`, inline: false }
                ],
                timestamp: new Date().toISOString()
            };
            await fetch(discordWebhook, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ embeds: [embed] })
            }).catch(() => {});
        } catch {}
    }

    // 2. Telegram Alert
    if (tgToken && tgChatId) {
        try {
            const itemsList = Array.isArray(order.items) ? order.items : [];
            const itemName = itemsList[0]?.name || itemsList[0]?.title || (typeof order.items === 'string' ? order.items : 'Item');
            const totalNum = Number(order.total || 0);
            const msg = `🎉 *NEW SALE!*\n\n🏬 *Store*: ${order.storeId}\n💰 *Total*: ${totalNum.toFixed(2)} ${order.currency || 'USD'}\n📦 *Item*: ${itemName}\n👤 *Buyer*: ${order.customerEmail}`;
            await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: tgChatId,
                    text: msg,
                    parse_mode: 'Markdown'
                })
            }).catch(() => {});
        } catch {}
    }
}

/**
 * ⚡ GumShop.online Gumroad Webhook Listener (Idempotent & Secure)
 * Receives Gumroad sale notifications, updates order to PAID in Supabase, and dispatches sale alerts.
 */
export async function POST(req) {
    try {
        const payload = await parseWebhookPayload(req);
        const requestUrl = new URL(req.url);

        // Verify optional configured secret first (supports header, query param ?secret=, or body field)
        const configuredSecret = process.env.GUMROAD_WEBHOOK_SECRET;
        let verifiedViaSecret = false;
        if (configuredSecret) {
            const incomingSecret = req.headers.get('x-gumroad-secret')
                || requestUrl.searchParams.get('secret')
                || payload.webhook_secret
                || '';
            if (!timingSafeCompare(String(incomingSecret), String(configuredSecret))) {
                console.warn('[Webhook] Rejected unauthorized webhook payload missing matching secret');
                return NextResponse.json({ error: 'Unauthorized webhook caller' }, { status: 401, headers: WEBHOOK_HEADERS });
            }
            verifiedViaSecret = true;
        }

        // Gumroad "Send test ping to URL" sends test=true; acknowledge 200 OK without creating any order
        const isTestPing = ['true', '1'].includes(String(payload.test || requestUrl.searchParams.get('test') || '').toLowerCase());
        if (isTestPing) {
            return NextResponse.json(
                { success: true, testPing: true, message: 'Gumroad test ping received successfully.' },
                { status: 200, headers: WEBHOOK_HEADERS }
            );
        }

        const saleId = payload.sale_id || payload.id;
        const orderId =
            payload.custom_fields?.order_id ||
            payload['custom_fields[order_id]'] ||
            payload.order_id ||
            payload.url_params?.orderId ||
            payload.url_params?.order_id ||
            payload['url_params[orderId]'] ||
            payload['url_params[order_id]'] ||
            saleId;

        if (!saleId && !orderId) {
            return NextResponse.json({ error: 'Missing sale_id or order_id in webhook payload' }, { status: 400, headers: WEBHOOK_HEADERS });
        }

        let storeId =
            payload.custom_fields?.store_id ||
            payload['custom_fields[store_id]'] ||
            payload.url_params?.store ||
            payload.url_params?.storeId ||
            payload['url_params[store]'] ||
            payload['url_params[storeId]'] ||
            payload['url_params[store_id]'];
        if (!storeId || storeId === 'undefined') {
            storeId = 'store_default';
        }

        let effectiveStoreId = String(storeId);
        if ((!effectiveStoreId || effectiveStoreId === 'store_default') && orderId) {
            try {
                const existing = await getServerOrder(orderId);
                if (existing?.storeId && existing.storeId !== 'store_default') {
                    effectiveStoreId = existing.storeId;
                }
            } catch {}
        }

        if (!verifiedViaSecret) {
            const token = (await getServerGumroadToken(effectiveStoreId)) || await getServerGumroadToken();
            if (!token || !saleId) {
                return NextResponse.json({ error: 'Unauthorized webhook caller (missing secret or Gumroad sale verification)' }, { status: 401, headers: WEBHOOK_HEADERS });
            }
            const verifyRes = await fetch(`https://api.gumroad.com/v2/sales/${encodeURIComponent(saleId)}?access_token=${encodeURIComponent(token)}`, {
                headers: { 'Accept': 'application/json' },
                signal: AbortSignal.timeout(6000)
            }).catch(() => null);
            const verifyJson = verifyRes && verifyRes.ok ? await verifyRes.json().catch(() => null) : null;
            if (!verifyJson?.success || !verifyJson?.sale || verifyJson.sale.refunded || verifyJson.sale.disputed) {
                return NextResponse.json({ error: 'Unauthorized or invalid Gumroad sale reference' }, { status: 401, headers: WEBHOOK_HEADERS });
            }
        }

        // 1. Idempotency Check: Prevent duplicate processing of the same sale
        if (saleId && await isSaleProcessed(saleId)) {
            return NextResponse.json({ message: 'Sale already processed', saleId }, { status: 200 });
        }

        // Extract customer and payment details
        const email = payload.email || payload.buyer_email || payload.customer_email || 'guest@gumshop.online';
        const pricePaid = parseFloat(payload.price || payload.amount || 0) / 100; // Gumroad prices are in cents
        const currency = (payload.currency || 'USD').toUpperCase();
        
        let shippingAddress = {};
        if (payload.shipping_address) {
            try {
                shippingAddress = typeof payload.shipping_address === 'string' 
                    ? JSON.parse(payload.shipping_address) 
                    : payload.shipping_address;
            } catch (e) {
                shippingAddress = { raw: payload.shipping_address };
            }
        }

        let items = [];
        const rawItems = payload.custom_fields?.items || payload['custom_fields[items]'] || payload['url_params[items]'];
        if (rawItems) {
            try {
                items = typeof rawItems === 'string' ? JSON.parse(rawItems) : rawItems;
            } catch (e) {}
        }
        if (!Array.isArray(items) || items.length === 0) {
            items = [{
                name: payload.product_name || 'Product',
                quantity: parseInt(payload.quantity || 1),
                price: pricePaid
            }];
        }

        // 2. Verified Paid Order Data
        const orderData = {
            id: String(orderId),
            orderId: String(orderId),
            storeId: effectiveStoreId,
            customer: {
                name: payload.full_name || payload.buyer_name || (email ? String(email).split('@')[0] : 'Customer'),
                email: email,
                shippingAddress: shippingAddress,
            },
            customerEmail: email,
            customerName: payload.full_name || payload.buyer_name || (email ? String(email).split('@')[0] : 'Customer'),
            shippingAddress: shippingAddress,
            items: items,
            total: pricePaid,
            subtotal: pricePaid,
            currency: currency,
            paymentStatus: PaymentStatus.PAID,
            orderStatus: OrderStatus.CONFIRMED,
            fulfillmentStatus: FulfillmentStatus.UNFULFILLED,
            shipmentStatus: ShipmentStatus.NOT_AVAILABLE,
            isPaid: true,
            paymentMethod: 'Gumroad Verified Checkout',
            gumroadSaleId: saleId,
            saleId: saleId,
            verifiedAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
        };

        // 3. Persist verified order to authoritative Supabase
        await saveServerOrder(orderId, orderData);

        if (saleId) {
            await markSaleProcessed(saleId, orderId);
        }

        // 4. Dispatch real-time sale alert
        dispatchSaleAlert(orderData).catch(() => {});

        return NextResponse.json({ 
            success: true, 
            message: 'Payment verified and order confirmed successfully',
            orderId 
        }, { status: 200 });

    } catch (error) {
        console.error('Gumroad webhook error:', error);
        return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
    }
}
