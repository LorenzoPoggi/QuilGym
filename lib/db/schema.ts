import { relations, sql } from "drizzle-orm";
import { bigint, bigserial, boolean, check, date, doublePrecision, index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
};

export const productStatus = pgEnum("product_status", ["active", "draft", "archived"]);

export const brands = pgTable("brands", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  ...timestamps,
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  position: integer("position").notNull().default(0),
  ...timestamps,
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  brandId: integer("brand_id").references(() => brands.id, { onDelete: "restrict" }),
  categoryId: integer("category_id").notNull().references(() => categories.id, { onDelete: "restrict" }),
  description: text("description"),
  status: productStatus("status").notNull().default("draft"),
  isFeatured: boolean("is_featured").notNull().default(false),
  ...timestamps,
}, (table) => [
  index("products_category_idx").on(table.categoryId),
  index("products_brand_idx").on(table.brandId),
  index("products_status_idx").on(table.status),
]);

/**
 * Importes en pesos enteros (ARS). `stock` null significa que todavía no se
 * controla inventario para esa variante: se vende como disponible.
 */
export const productVariants = pgTable("product_variants", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  sku: text("sku").notNull().unique(),
  label: text("label"),
  priceArs: integer("price_ars").notNull(),
  compareAtPriceArs: integer("compare_at_price_ars"),
  stock: integer("stock"),
  isDefault: boolean("is_default").notNull().default(false),
  position: integer("position").notNull().default(0),
  ...timestamps,
}, (table) => [
  index("product_variants_product_idx").on(table.productId),
  uniqueIndex("product_variants_one_default_idx").on(table.productId).where(sql`${table.isDefault}`),
  check("product_variants_price_check", sql`${table.priceArs} >= 0`),
  check("product_variants_compare_at_check", sql`${table.compareAtPriceArs} is null or ${table.compareAtPriceArs} > ${table.priceArs}`),
  check("product_variants_stock_check", sql`${table.stock} is null or ${table.stock} >= 0`),
]);

export const productImageKind = pgEnum("product_image_kind", ["product", "nutrition"]);

/** Galería del producto: fotos del envase y rótulos de información nutricional. */
export const productImages = pgTable("product_images", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  /** Ruta pública (p. ej. /assets/products/<slug>/01.webp) o URL absoluta de un storage. */
  url: text("url").notNull(),
  kind: productImageKind("kind").notNull().default("product"),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  position: integer("position").notNull().default(0),
  ...timestamps,
}, (table) => [index("product_images_product_idx").on(table.productId, table.position)]);

/**
 * Fotos propias de una variante (p. ej. cada sabor). Tabla aparte, como las de las migraciones opcionales:
 * el código comprueba que exista (`tableExists`) y, si una variante no tiene fotos, usa `product_images`.
 */
export const variantImages = pgTable("variant_images", {
  id: serial("id").primaryKey(),
  variantId: integer("variant_id").notNull().references(() => productVariants.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  kind: productImageKind("kind").notNull().default("product"),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  position: integer("position").notNull().default(0),
  ...timestamps,
}, (table) => [index("variant_images_variant_idx").on(table.variantId, table.position)]);

/** Carrito de invitado; el id (uuid aleatorio) viaja en una cookie HttpOnly. */
export const carts = pgTable("carts", {
  id: uuid("id").primaryKey().defaultRandom(),
  couponCode: text("coupon_code"),
  ...timestamps,
});

export const cartItems = pgTable("cart_items", {
  id: serial("id").primaryKey(),
  cartId: uuid("cart_id").notNull().references(() => carts.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").notNull().references(() => productVariants.id, { onDelete: "cascade" }),
  quantity: integer("quantity").notNull(),
  /** Precio unitario que vio el cliente; sirve solo para avisar cambios, nunca para cobrar. */
  seenPriceArs: integer("seen_price_ars").notNull(),
  ...timestamps,
}, (table) => [
  uniqueIndex("cart_items_cart_variant_idx").on(table.cartId, table.variantId),
  check("cart_items_quantity_check", sql`${table.quantity} > 0`),
]);

export const couponKind = pgEnum("coupon_kind", ["percent", "fixed"]);

export const coupons = pgTable("coupons", {
  id: serial("id").primaryKey(),
  /** Siempre en mayúsculas. */
  code: text("code").notNull().unique(),
  description: text("description"),
  kind: couponKind("kind").notNull(),
  /** Porcentaje (1–100) o monto fijo en ARS según `kind`. */
  value: integer("value").notNull(),
  minSubtotalArs: integer("min_subtotal_ars"),
  startsAt: timestamp("starts_at", { withTimezone: true }),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  maxRedemptions: integer("max_redemptions"),
  redemptions: integer("redemptions").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
  ...timestamps,
}, (table) => [
  check("coupons_value_check", sql`${table.value} > 0 and (${table.kind} = 'fixed' or ${table.value} <= 100)`),
]);

export const cartsRelations = relations(carts, ({ many }) => ({ items: many(cartItems) }));
export const cartItemsRelations = relations(cartItems, ({ one }) => ({
  cart: one(carts, { fields: [cartItems.cartId], references: [carts.id] }),
  variant: one(productVariants, { fields: [cartItems.variantId], references: [productVariants.id] }),
}));

export const brandsRelations =relations(brands, ({ many }) => ({ products: many(products) }));
export const categoriesRelations = relations(categories, ({ many }) => ({ products: many(products) }));
export const productsRelations = relations(products, ({ one, many }) => ({
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  variants: many(productVariants),
  images: many(productImages),
}));
export const productImagesRelations = relations(productImages, ({ one }) => ({
  product: one(products, { fields: [productImages.productId], references: [products.id] }),
}));
export const productVariantsRelations = relations(productVariants, ({ one }) => ({
  product: one(products, { fields: [productVariants.productId], references: [products.id] }),
}));

export type Brand = typeof brands.$inferSelect;
export type Category = typeof categories.$inferSelect;
export type Product = typeof products.$inferSelect;
export type ProductVariant = typeof productVariants.$inferSelect;
export type ProductImageRow = typeof productImages.$inferSelect;

export const orderStatus = pgEnum("order_status", ["pending", "approved", "rejected", "cancelled", "refunded"]);
/** `local` (migración 0010): entrega propia de QuilGym dentro del radio del local. */
export const deliveryMethod = pgEnum("delivery_method", ["pickup", "shipping", "local"]);
export const paymentMethod = pgEnum("payment_method", ["mercadopago", "transfer", "cash"]);
export const subscriptionStatus = pgEnum("subscription_status", ["pending", "authorized", "paused", "cancelled", "payment_failed"]);

/** Pack mensual del cliente. Nunca se almacenan datos de tarjeta; Mercado Pago conserva el medio de pago. */
export const monthlySubscriptions = pgTable("monthly_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(), userId: text("user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  providerId: text("provider_id").unique(), status: subscriptionStatus("status").notNull().default("pending"),
  reason: text("reason").notNull(), payerEmail: text("payer_email").notNull(), frequency: integer("frequency").notNull().default(1),
  frequencyType: text("frequency_type").notNull().default("months"), discountPercent: integer("discount_percent").notNull().default(10),
  subtotalArs: integer("subtotal_ars").notNull(), discountArs: integer("discount_ars").notNull(), totalArs: integer("total_ars").notNull(),
  delivery: deliveryMethod("delivery").notNull(), address: jsonb("address").$type<{ street: string; number: string; apartment: string; postalCode: string; city: string; province: string }>(),
  nextPaymentAt: timestamp("next_payment_at", { withTimezone: true }), authorizedAt: timestamp("authorized_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [index("monthly_subscriptions_user_idx").on(t.userId, t.createdAt), index("monthly_subscriptions_status_idx").on(t.status),
  check("monthly_subscriptions_amount_check", sql`${t.frequency} > 0 and ${t.discountPercent} between 0 and 100 and ${t.subtotalArs} >= 0 and ${t.discountArs} >= 0 and ${t.discountArs} <= ${t.subtotalArs} and ${t.totalArs} = ${t.subtotalArs} - ${t.discountArs}`)]);

export const monthlySubscriptionItems = pgTable("monthly_subscription_items", {
  id: serial("id").primaryKey(), subscriptionId: uuid("subscription_id").notNull().references(() => monthlySubscriptions.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  sku: text("sku").notNull(), name: text("name").notNull(), variantLabel: text("variant_label"), slug: text("slug").notNull(),
  quantity: integer("quantity").notNull(), unitPriceArs: integer("unit_price_ars").notNull(),
}, (t) => [index("monthly_subscription_items_subscription_idx").on(t.subscriptionId), check("monthly_subscription_items_values_check", sql`${t.quantity} > 0 and ${t.unitPriceArs} >= 0`)]);

/** Eventos recibidos del ciclo recurrente; provider_payment_id evita duplicar un pedido ante webhooks repetidos. */
export const subscriptionPayments = pgTable("subscription_payments", {
  id: uuid("id").primaryKey().defaultRandom(), subscriptionId: uuid("subscription_id").notNull().references(() => monthlySubscriptions.id, { onDelete: "restrict" }),
  providerPaymentId: text("provider_payment_id").notNull().unique(), status: text("status").notNull(), amountArs: integer("amount_ars").notNull(),
  orderId: uuid("order_id").references(() => orders.id, { onDelete: "set null" }), paidAt: timestamp("paid_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [index("subscription_payments_subscription_idx").on(t.subscriptionId, t.createdAt)]);

export const subscriptionEmails = pgTable("subscription_emails", {
  id: uuid("id").primaryKey().defaultRandom(), subscriptionId: uuid("subscription_id").notNull().references(() => monthlySubscriptions.id, { onDelete: "cascade" }),
  cycleDate: date("cycle_date").notNull(), sentAt: timestamp("sent_at", { withTimezone: true }), attempts: integer("attempts").notNull().default(0),
  ...timestamps,
}, (t) => [uniqueIndex("subscription_emails_cycle_idx").on(t.subscriptionId, t.cycleDate)]);

/** Better Auth: sesiones revocables y credenciales con hash, nunca contraseñas en claro. */
export const users = pgTable("users", {
  id: text("id").primaryKey(), name: text("name").notNull(), email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false), image: text("image"),
  marketingConsent: boolean("marketing_consent").notNull().default(false),
  ...timestamps,
});
export const authSessions = pgTable("auth_sessions", {
  id: text("id").primaryKey(), token: text("token").notNull().unique(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"), userAgent: text("user_agent"), ...timestamps,
}, (t) => [index("auth_sessions_user_idx").on(t.userId)]);
export const authAccounts = pgTable("auth_accounts", {
  id: text("id").primaryKey(), userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(), password: text("password"),
  accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"), scope: text("scope"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }), ...timestamps,
}, (t) => [index("auth_accounts_user_idx").on(t.userId), uniqueIndex("auth_accounts_provider_idx").on(t.providerId, t.accountId)]);
export const authVerifications = pgTable("auth_verifications", {
  id: text("id").primaryKey(), identifier: text("identifier").notNull(), value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), ...timestamps,
}, (t) => [index("auth_verifications_identifier_idx").on(t.identifier)]);
export const authRateLimits = pgTable("auth_rate_limits", {
  id: text("id").primaryKey(), key: text("key").notNull().unique(), count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});
export const favorites = pgTable("favorites", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("favorites_user_product_idx").on(t.userId, t.productId)]);

/** Búsquedas recientes privadas de cada cuenta. */
export const searchHistory = pgTable("search_history", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  query: text("query").notNull(),
  normalizedQuery: text("normalized_query").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("search_history_user_query_idx").on(t.userId, t.normalizedQuery),
  index("search_history_user_created_idx").on(t.userId, t.createdAt),
]);

export const orders = pgTable("orders", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
  cartId: uuid("cart_id").notNull().references(() => carts.id, { onDelete: "restrict" }),
  checkoutKey: uuid("checkout_key").notNull(),
  isDemo: boolean("is_demo").notNull().default(false),
  status: orderStatus("status").notNull().default("pending"),
  paymentMethod: paymentMethod("payment_method").notNull(),
  paymentChoice: text("payment_choice").notNull().default("mercadopago"),
  name: text("name").notNull(), email: text("email").notNull(), phone: text("phone").notNull(),
  delivery: deliveryMethod("delivery").notNull(),
  address: jsonb("address").$type<{ street: string; number: string; apartment: string; postalCode: string; city: string; province: string }>(),
  notes: text("notes").notNull().default(""),
  pickupDetails: jsonb("pickup_details").$type<{ address: string; hours: string }>(),
  bankDetails: jsonb("bank_details").$type<{ account: string; holder: string; taxId: string }>(),
  subtotalArs: integer("subtotal_ars").notNull(), discountArs: integer("discount_ars").notNull(),
  shippingArs: integer("shipping_ars").notNull(), totalArs: integer("total_ars").notNull(),
  couponCode: text("coupon_code"),
  consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  resourcesReleasedAt: timestamp("resources_released_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [
  uniqueIndex("orders_cart_checkout_idx").on(t.cartId, t.checkoutKey),
  index("orders_status_idx").on(t.status),
  check("orders_totals_check", sql`${t.subtotalArs} >= 0 and ${t.discountArs} >= 0 and ${t.discountArs} <= ${t.subtotalArs} and ${t.shippingArs} >= 0 and ${t.totalArs} = ${t.subtotalArs} - ${t.discountArs} + ${t.shippingArs}`),
  // Efectivo solo con retiro o con entrega propia (esta última, además, solo con LOCAL_DELIVERY_CASH=true en la app).
  // El cast a texto evita usar el valor nuevo del enum en la misma transacción que lo agrega (migración 0010).
  check("orders_cash_pickup_check", sql`${t.paymentMethod} <> 'cash' or ${t.delivery}::text in ('pickup', 'local')`),
]);

export const orderItems = pgTable("order_items", {
  id: serial("id").primaryKey(), orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  sku: text("sku").notNull(), name: text("name").notNull(), variantLabel: text("variant_label"), slug: text("slug").notNull(),
  quantity: integer("quantity").notNull(), unitPriceArs: integer("unit_price_ars").notNull(),
  stockReserved: boolean("stock_reserved").notNull(),
}, (t) => [index("order_items_order_idx").on(t.orderId), check("order_items_values_check", sql`${t.quantity} > 0 and ${t.unitPriceArs} >= 0`)]);

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(), orderId: uuid("order_id").notNull().unique().references(() => orders.id, { onDelete: "cascade" }),
  providerId: text("provider_id").unique(), preferenceId: text("preference_id"),
  status: orderStatus("status").notNull().default("pending"),
  providerUpdatedAt: timestamp("provider_updated_at", { withTimezone: true }),
  ticketUrl: text("ticket_url"),
  ...timestamps,
});

export const shipments = pgTable("shipments", {
  id: uuid("id").primaryKey().defaultRandom(), orderId: uuid("order_id").notNull().unique().references(() => orders.id, { onDelete: "cascade" }),
  label: text("label").notNull(), estimate: text("estimate").notNull(),
  status: text("status").notNull().default("pending"), trackingCode: text("tracking_code"),
  ...timestamps,
});

export const orderEmails = pgTable("order_emails", {
  id: uuid("id").primaryKey().defaultRandom(), orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
  event: text("event").notNull(), sentAt: timestamp("sent_at", { withTimezone: true }),
  attempts: integer("attempts").notNull().default(0),
  ...timestamps,
}, (t) => [uniqueIndex("order_emails_event_idx").on(t.orderId, t.event)]);

/** Historial de cambios de stock hechos desde el panel. `null` = sin control de inventario. */
export const productStockChanges = pgTable("product_stock_changes", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  variantId: integer("variant_id").references(() => productVariants.id, { onDelete: "set null" }),
  sku: text("sku").notNull(), previousStock: integer("previous_stock"), newStock: integer("new_stock"),
  source: text("source").notNull().default("admin"), changedBy: text("changed_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("product_stock_changes_product_idx").on(t.productId, t.createdAt)]);

/**
 * Factura por pedido (migración 0008). Se crea al aprobarse el pago, o antes si el comprador informó DNI/CUIT
 * en el checkout. `pending` = a emitir por el proveedor con API; `processing` = enviada al proveedor, sin respuesta
 * todavía; `manual` = a emitir en «Comprobantes en línea» y registrar desde el panel; `issued` = con CAE;
 * `failed` = el proveedor la rechazó (ver `error`). El código tolera que la tabla falte (to_regclass).
 */
export const invoices = pgTable("invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  orderId: uuid("order_id").notNull().unique().references(() => orders.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("pending"),
  provider: text("provider").notNull().default("manual"),
  voucherType: text("voucher_type"),
  pointOfSale: integer("point_of_sale"),
  number: integer("number"),
  cae: text("cae"),
  caeDueDate: date("cae_due_date", { mode: "string" }),
  issuedAt: timestamp("issued_at", { withTimezone: true }),
  amountArs: integer("amount_ars").notNull(),
  receiverDocType: text("receiver_doc_type").notNull().default("CF"),
  receiverDocNumber: text("receiver_doc_number"),
  receiverName: text("receiver_name"),
  pdfUrl: text("pdf_url"),
  error: text("error"),
  attempts: integer("attempts").notNull().default(0),
  registeredBy: text("registered_by"),
  ...timestamps,
}, (t) => [
  index("invoices_status_idx").on(t.status),
  uniqueIndex("invoices_voucher_idx").on(t.voucherType, t.pointOfSale, t.number),
  check("invoices_status_check", sql`${t.status} in ('pending', 'processing', 'issued', 'failed', 'manual')`),
  check("invoices_receiver_check", sql`${t.receiverDocType} in ('CF', 'DNI', 'CUIT') and (${t.receiverDocType} = 'CF' or ${t.receiverDocNumber} is not null)`),
  check("invoices_voucher_check", sql`${t.voucherType} is null or ${t.voucherType} in ('A', 'B', 'C')`),
  check("invoices_amount_check", sql`${t.amountArs} > 0`),
]);
export type Invoice = typeof invoices.$inferSelect;

/**
 * Métricas de rentabilidad (migración 0009). Tablas aparte a propósito: agregar columnas a variantes, ítems o
 * pagos rompería cualquier `select()` de esas tablas mientras la migración no esté aplicada. El código consulta
 * `to_regclass` antes de usarlas (ver lib/db/table-exists.ts).
 */
export const productCosts = pgTable("product_costs", {
  variantId: integer("variant_id").primaryKey().references(() => productVariants.id, { onDelete: "cascade" }),
  /** Costo unitario de compra en ARS, sin IVA recuperable si corresponde. */
  costArs: integer("cost_ars").notNull(),
  ...timestamps,
}, (t) => [check("product_costs_cost_check", sql`${t.costArs} >= 0`)]);

/** Costo unitario congelado al momento de la venta: cambiar el costo después no altera la ganancia histórica. */
export const orderItemCosts = pgTable("order_item_costs", {
  orderItemId: integer("order_item_id").primaryKey().references(() => orderItems.id, { onDelete: "cascade" }),
  unitCostArs: integer("unit_cost_ars").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("order_item_costs_cost_check", sql`${t.unitCostArs} >= 0`)]);

/** Comisiones reales que informa Mercado Pago en cada pago aprobado (fee_details y neto recibido). */
export const paymentFees = pgTable("payment_fees", {
  orderId: uuid("order_id").primaryKey().references(() => orders.id, { onDelete: "cascade" }),
  providerId: text("provider_id").notNull(),
  feeArs: integer("fee_ars").notNull(),
  netReceivedArs: integer("net_received_ars"),
  ...timestamps,
}, (t) => [check("payment_fees_fee_check", sql`${t.feeArs} >= 0`)]);

/**
 * Entrega y seguimiento (migración 0010). Tablas aparte por la misma razón que 0009: columnas nuevas en
 * `orders`, `shipments` o `product_variants` romperían sus `select()` mientras la migración no esté aplicada.
 * El código consulta `to_regclass` antes de usarlas (lib/db/table-exists.ts).
 */
/** Opción de entrega elegida y, para la entrega propia, el punto geocodificado por el servidor. */
export const orderDelivery = pgTable("order_delivery", {
  orderId: uuid("order_id").primaryKey().references(() => orders.id, { onDelete: "cascade" }),
  /** `local`, `rate:<id>`, `carrier:<servicio>` o `pickup`. */
  optionId: text("option_id").notNull(),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  distanceM: integer("distance_m"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("order_delivery_point_check", sql`(${t.lat} is null and ${t.lng} is null) or (${t.lat} between -90 and 90 and ${t.lng} between -180 and 180)`),
  check("order_delivery_distance_check", sql`${t.distanceM} is null or ${t.distanceM} >= 0`),
]);

/** Datos del transportista para un envío: referencia, URL de seguimiento y ventana de llegada. */
export const shipmentTracking = pgTable("shipment_tracking", {
  shipmentId: uuid("shipment_id").primaryKey().references(() => shipments.id, { onDelete: "cascade" }),
  /** `own` (entrega propia), `correo_argentino` o `mock` (simulación). */
  carrier: text("carrier").notNull(),
  /** Servicio cotizado (p. ej. `D:CP`), para dar de alta el envío con el mismo producto. */
  serviceId: text("service_id"),
  carrierShipmentId: text("carrier_shipment_id"),
  trackingUrl: text("tracking_url"),
  etaFrom: timestamp("eta_from", { withTimezone: true }),
  etaTo: timestamp("eta_to", { withTimezone: true }),
  trackingCheckedAt: timestamp("tracking_checked_at", { withTimezone: true }),
  ...timestamps,
}, (t) => [check("shipment_tracking_carrier_check", sql`${t.carrier} in ('own', 'correo_argentino', 'mock')`)]);

/** Línea de tiempo del envío (panel y transportista). El índice único evita duplicar al sincronizar. */
export const shipmentEvents = pgTable("shipment_events", {
  id: serial("id").primaryKey(),
  shipmentId: uuid("shipment_id").notNull().references(() => shipments.id, { onDelete: "cascade" }),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  status: text("status").notNull(),
  description: text("description").notNull(),
  location: text("location"),
  lat: doublePrecision("lat"),
  lng: doublePrecision("lng"),
  source: text("source").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("shipment_events_dedupe_idx").on(t.shipmentId, t.occurredAt, t.description),
  check("shipment_events_source_check", sql`${t.source} in ('admin', 'carrier')`),
]);

/** Última posición del repartidor en la entrega propia; se borra al entregar o a las 4 h. */
export const courierPositions = pgTable("courier_positions", {
  shipmentId: uuid("shipment_id").primaryKey().references(() => shipments.id, { onDelete: "cascade" }),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  accuracyM: integer("accuracy_m"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("courier_positions_point_check", sql`${t.lat} between -90 and 90 and ${t.lng} between -180 and 180`)]);

/** Peso y medidas reales de una variante para cotizar con el transportista (default por categoría si falta). */
export const variantShipping = pgTable("variant_shipping", {
  variantId: integer("variant_id").primaryKey().references(() => productVariants.id, { onDelete: "cascade" }),
  weightGrams: integer("weight_grams"),
  lengthCm: integer("length_cm"),
  widthCm: integer("width_cm"),
  heightCm: integer("height_cm"),
  ...timestamps,
}, (t) => [check("variant_shipping_values_check", sql`(${t.weightGrams} is null or ${t.weightGrams} > 0) and (${t.lengthCm} is null or ${t.lengthCm} > 0) and (${t.widthCm} is null or ${t.widthCm} > 0) and (${t.heightCm} is null or ${t.heightCm} > 0)`)]);

/**
 * Analítica propia y anónima (migración 0011): una fila por evento. `visitor_id` y `session_id` son UUID aleatorios
 * de cookies propias; no se guarda IP, email ni ningún dato personal. Se purgan los eventos de más de 400 días.
 */
export const analyticsEvents = pgTable("analytics_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  visitorId: uuid("visitor_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  type: text("type").notNull(),
  path: text("path").notNull(),
  productSlug: text("product_slug"),
  referrerHost: text("referrer_host"),
  utmSource: text("utm_source"),
  utmMedium: text("utm_medium"),
  utmCampaign: text("utm_campaign"),
  device: text("device").notNull(),
}, (t) => [
  index("analytics_events_occurred_idx").on(t.occurredAt),
  index("analytics_events_type_occurred_idx").on(t.type, t.occurredAt),
  index("analytics_events_visitor_idx").on(t.visitorId, t.occurredAt),
  check("analytics_events_type_check", sql`${t.type} in ('page_view', 'product_view', 'add_to_cart', 'checkout_start')`),
  check("analytics_events_device_check", sql`${t.device} in ('mobile', 'tablet', 'desktop')`),
]);

/** Visitante y sesión que crearon cada pedido, para medir la conversión sin agregar columnas a `orders`. */
export const analyticsOrderVisitors = pgTable("analytics_order_visitors", {
  orderId: uuid("order_id").primaryKey().references(() => orders.id, { onDelete: "cascade" }),
  visitorId: uuid("visitor_id").notNull(),
  sessionId: uuid("session_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
