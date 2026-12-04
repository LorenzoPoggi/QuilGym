import "server-only";
import type { CheckoutConfig } from "./checkout-types";
import { parseCheckoutEnv, readBankDetails, readCardThreeDsMode, readOrderAccessSecret, readPaymentNotificationUrl, readPendingOrderTtlHours, readSiteUrl } from "./checkout-env";
import { orderAccessToken } from "./order-access";
import { readStoreDeliverySettings } from "./store-delivery-settings";

export function siteUrl() {
  return readSiteUrl(process.env);
}

export function paymentNotificationUrl() {
  return readPaymentNotificationUrl(process.env);
}

export function cardThreeDsMode() {
  return readCardThreeDsMode(process.env);
}

export function bankDetails() {
  return readBankDetails(process.env);
}

export function orderAccessSecret() {
  return readOrderAccessSecret(process.env);
}

/** URL firmada del pedido, fijada al despliegue creador en Preview. Null sin origen válido. */
export function orderPageUrl(orderId: string) {
  const site = siteUrl();
  if (!site) return null;
  const token = orderAccessToken(orderId, orderAccessSecret());
  return `${site}/checkout/confirmacion/${orderId}${token ? `?t=${token}` : ""}`;
}

/** URL firmada del seguimiento (`/pedido/[id]`), con el mismo token que la confirmación. Null sin origen válido. */
export function orderTrackingUrl(orderId: string) {
  const site = siteUrl();
  if (!site) return null;
  const token = orderAccessToken(orderId, orderAccessSecret());
  return `${site}/pedido/${orderId}${token ? `?t=${token}` : ""}`;
}

export function pendingOrderTtlHours() {
  return readPendingOrderTtlHours(process.env).hours;
}

/** Cada medio se habilita solo con su configuración completa; ver `npm run checkout:check`. */
export function getCheckoutConfig(): CheckoutConfig {
  return parseCheckoutEnv(process.env).config;
}

/** Configuración segura para cotizar y validar entregas usando el radio y la tarifa del panel. */
export async function getDeliveryCheckoutConfig(): Promise<CheckoutConfig> {
  const config = getCheckoutConfig();
  const settings = await readStoreDeliverySettings();
  return {
    ...config,
    localDelivery: config.localDelivery
      ? { ...config.localDelivery, radiusKm: settings.localRadiusKm, minFeeArs: settings.localFeeArs }
      : null,
  };
}
