"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveStoreDeliverySettings } from "@/lib/admin-delivery-actions";
import { formatArs } from "@/lib/commerce";

export function StoreDeliverySettingsForm({ radiusKm, feeArs, disabled = false }: { radiusKm: number; feeArs: number; disabled?: boolean }) {
  const router = useRouter();
  const [radius, setRadius] = useState(String(radiusKm));
  const [fee, setFee] = useState(String(feeArs));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const result = await saveStoreDeliverySettings({ localRadiusKm: radius.replace(",", "."), localFeeArs: fee });
      if (!result.ok) { setError(result.error); return; }
      setMessage("Configuración guardada. Se aplicará a las próximas cotizaciones."); router.refresh();
    } catch { setError("No pudimos guardar la configuración. Intentá nuevamente."); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit}>
    <div className="admin-form-row">
      <label>Radio de entrega propia (km)<input type="number" min="0.1" max="30" step="0.1" inputMode="decimal" value={radius} onChange={(event) => setRadius(event.target.value)} disabled={disabled || busy} required/><small className="admin-help">Hasta esta distancia, QuilGym organiza la entrega local.</small></label>
      <label>Tarifa mínima de entrega ($)<input type="number" min="0" max="10000000" step="1" inputMode="numeric" value={fee} onChange={(event) => setFee(event.target.value)} disabled={disabled || busy} required/><small className="admin-help">Se muestra y cobra en el checkout: {formatArs(Number(fee) || 0)}.</small></label>
    </div>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <button className="admin-primary" type="submit" disabled={disabled || busy}>{busy ? "Guardando…" : "Guardar configuración"}</button>
  </form>;
}
