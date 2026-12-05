import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { monthlySubscriptionItems, monthlySubscriptions, productVariants, products } from "./db/schema";

export const MONTHLY_DISCOUNT_PERCENT = 10;
export type MonthlyPackLineInput = { variantId: number; quantity: number };

/** Calcula importes exclusivamente con catálogo y precios vigentes consultados en servidor. */
export async function priceMonthlyPack(rawLines: unknown) {
  if (!Array.isArray(rawLines) || rawLines.length < 1 || rawLines.length > 20) throw new Error("Elegí entre 1 y 20 productos para tu pack mensual.");
  const quantities = new Map<number, number>();
  for (const raw of rawLines) {
    const row = raw as Partial<MonthlyPackLineInput>;
    if (!Number.isSafeInteger(row.variantId) || row.variantId! < 1 || !Number.isSafeInteger(row.quantity) || row.quantity! < 1 || row.quantity! > 20) throw new Error("Revisá los productos y cantidades del pack.");
    quantities.set(row.variantId!, (quantities.get(row.variantId!) ?? 0) + row.quantity!);
  }
  if (quantities.size > 20 || [...quantities.values()].some((quantity) => quantity > 20)) throw new Error("El pack supera la cantidad permitida.");
  const variants = await db.select({ variant: productVariants, product: products }).from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId)).where(inArray(productVariants.id, [...quantities.keys()]));
  if (variants.length !== quantities.size || variants.some(({ product }) => product.status !== "active")) throw new Error("Uno de los productos ya no está disponible.");
  const items = variants.map(({ variant, product }) => ({ variantId: variant.id, sku: variant.sku, name: product.name, variantLabel: variant.label, slug: product.slug,
    quantity: quantities.get(variant.id)!, unitPriceArs: variant.priceArs, stock: variant.stock }));
  if (items.some((line) => line.stock !== null && line.stock < line.quantity)) throw new Error("No hay stock suficiente para alguna cantidad del pack.");
  const subtotalArs = items.reduce((sum, line) => sum + line.unitPriceArs * line.quantity, 0);
  const discountArs = Math.floor(subtotalArs * MONTHLY_DISCOUNT_PERCENT / 100);
  return { items, subtotalArs, discountArs, totalArs: subtotalArs - discountArs };
}

function mpToken() { return process.env.MP_ACCESS_TOKEN?.trim(); }
export async function createMonthlyPreapproval(input: { id: string; reason: string; email: string; totalArs: number; siteUrl: string }) {
  const accessToken = mpToken();
  if (!accessToken) throw new Error("Mercado Pago no está configurado.");
  const response = await fetch("https://api.mercadopago.com/preapproval", { method: "POST", cache: "no-store", signal: AbortSignal.timeout(12_000),
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ reason: input.reason.slice(0, 120), external_reference: input.id, payer_email: input.email,
      auto_recurring: { frequency: 1, frequency_type: "months", transaction_amount: input.totalArs, currency_id: "ARS" },
      back_url: `${input.siteUrl}/cuenta/suscripciones?alta=retorno`, status: "pending" }) });
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { message?: string; error?: string };
    console.error("[Suscripciones] Mercado Pago rechazó el alta", { status: response.status, reason: error.error ?? "api_error" });
    throw new Error("Mercado Pago no pudo iniciar la suscripción. Revisá la configuración de pagos e intentá de nuevo.");
  }
  const result = await response.json() as { id?: string; init_point?: string };
  const checkout = safeSubscriptionUrl(result.init_point);
  if (!result.id || !checkout) throw new Error("Mercado Pago no devolvió un enlace válido para activar la suscripción.");
  return { providerId: result.id, checkout };
}

function safeSubscriptionUrl(value?: string) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === "https:" && /(^|\.)mercadopago\.com(\.ar)?$/.test(url.hostname) ? url.href : null; }
  catch { return null; }
}

export async function createMonthlySubscription(user: { id: string; name: string; email: string }, payload: { items: unknown; delivery: unknown; address?: unknown; phone?: unknown }) {
  if (payload.delivery !== "pickup" && payload.delivery !== "local" && payload.delivery !== "shipping") throw new Error("Elegí una modalidad de entrega válida.");
  if (payload.delivery === "shipping" || payload.delivery === "local") {
    const address = payload.address as Record<string, unknown> | undefined;
    if (!address || !["street", "number", "postalCode", "city", "province"].every((key) => typeof address[key] === "string" && String(address[key]).trim().length)) throw new Error("Completá la dirección de entrega.");
  }
  const priced = await priceMonthlyPack(payload.items);
  const reason = `Pack mensual QuilGym (${priced.items.length} productos)`;
  const [subscription] = await db.insert(monthlySubscriptions).values({ userId: user.id, reason, payerEmail: user.email, subtotalArs: priced.subtotalArs,
    discountArs: priced.discountArs, totalArs: priced.totalArs, delivery: payload.delivery, address: payload.address as typeof monthlySubscriptions.$inferInsert.address }).returning();
  try {
    for (const line of priced.items) await db.insert(monthlySubscriptionItems).values({ subscriptionId: subscription.id, variantId: line.variantId, sku: line.sku,
      name: line.name, variantLabel: line.variantLabel, slug: line.slug, quantity: line.quantity, unitPriceArs: line.unitPriceArs });
    const site = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
    const created = await createMonthlyPreapproval({ id: subscription.id, reason, email: user.email, totalArs: priced.totalArs, siteUrl: site });
    await db.update(monthlySubscriptions).set({ providerId: created.providerId }).where(eq(monthlySubscriptions.id, subscription.id));
    return { id: subscription.id, checkout: created.checkout, subtotalArs: priced.subtotalArs, discountArs: priced.discountArs, totalArs: priced.totalArs };
  } catch (error) {
    await db.update(monthlySubscriptions).set({ status: "cancelled", cancelledAt: new Date() }).where(and(eq(monthlySubscriptions.id, subscription.id), eq(monthlySubscriptions.status, "pending")));
    throw error;
  }
}

export async function listUserSubscriptions(userId: string) {
  const rows = await db.select().from(monthlySubscriptions).where(eq(monthlySubscriptions.userId, userId)).orderBy(asc(monthlySubscriptions.createdAt));
  if (!rows.length) return [];
  const lines = await db.select().from(monthlySubscriptionItems).where(inArray(monthlySubscriptionItems.subscriptionId, rows.map((row) => row.id))).orderBy(asc(monthlySubscriptionItems.id));
  return rows.map((row) => ({ ...row, items: lines.filter((line) => line.subscriptionId === row.id) }));
}
