import "server-only";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { storeDeliverySettings } from "./db/schema";
import { tableExists } from "./db/table-exists";
import { DEFAULT_LOCAL_DELIVERY_RADIUS_KM } from "./checkout-env";

export const DEFAULT_STORE_DELIVERY_SETTINGS = { localRadiusKm: DEFAULT_LOCAL_DELIVERY_RADIUS_KM, localFeeArs: 0 } as const;

export async function readStoreDeliverySettings() {
  if (!await tableExists(db, "store_delivery_settings").catch(() => false)) {
    return { ...DEFAULT_STORE_DELIVERY_SETTINGS, available: false as const, updatedAt: null as Date | null };
  }
  const [row] = await db.select().from(storeDeliverySettings).where(eq(storeDeliverySettings.id, 1)).limit(1);
  return row
    ? { localRadiusKm: row.localRadiusKm, localFeeArs: row.localFeeArs, available: true as const, updatedAt: row.updatedAt }
    : { ...DEFAULT_STORE_DELIVERY_SETTINGS, available: true as const, updatedAt: null as Date | null };
}
