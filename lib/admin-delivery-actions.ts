"use server";

import { revalidatePath } from "next/cache";
import { getAdminUser } from "./admin-auth";
import { db } from "./db";
import { storeDeliverySettings } from "./db/schema";
import { tableExists } from "./db/table-exists";

export type DeliverySettingsResult = { ok: true } | { ok: false; error: string };

export async function saveStoreDeliverySettings(input: { localRadiusKm: unknown; localFeeArs: unknown }): Promise<DeliverySettingsResult> {
  const admin = await getAdminUser();
  if (!admin) return { ok: false, error: "No tenés permisos para cambiar la configuración." };
  const radius = Number(input.localRadiusKm);
  const fee = Number(input.localFeeArs);
  if (!Number.isFinite(radius) || radius < 0.1 || radius > 30) return { ok: false, error: "El radio debe estar entre 0,1 y 30 km." };
  if (!Number.isSafeInteger(fee) || fee < 0 || fee > 10_000_000) return { ok: false, error: "El costo debe ser un monto entero entre $0 y $10.000.000." };
  if (!await tableExists(db, "store_delivery_settings")) return { ok: false, error: "La configuración aún no está disponible. Aplicá la migración 0013 en la base de Preview." };
  try {
    await db.insert(storeDeliverySettings).values({ id: 1, localRadiusKm: radius, localFeeArs: fee, updatedBy: admin.email })
      .onConflictDoUpdate({ target: storeDeliverySettings.id, set: { localRadiusKm: radius, localFeeArs: fee, updatedBy: admin.email, updatedAt: new Date() } });
    revalidatePath("/admin/configuracion/envios");
    revalidatePath("/checkout");
    return { ok: true };
  } catch {
    return { ok: false, error: "No pudimos guardar la configuración. Intentá nuevamente." };
  }
}
