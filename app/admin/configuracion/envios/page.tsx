import { requireAdminUser } from "@/lib/admin-auth";
import { readStoreDeliverySettings } from "@/lib/store-delivery-settings";
import { StoreDeliverySettingsForm } from "@/components/admin-delivery-settings";

export const metadata = { title: "Envíos | Administración QuilGym" };

export default async function AdminDeliverySettingsPage() {
  await requireAdminUser();
  const settings = await readStoreDeliverySettings();
  return <div className="admin-content">
    <header className="admin-page-head"><div><p className="admin-eyebrow">CONFIGURACIÓN DE LA TIENDA</p><h1>Entregas</h1><p>Definí cuándo QuilGym hace la entrega propia y cuánto se cobra. Fuera de esa zona se cotiza con el transportista configurado.</p></div></header>
    {!settings.available && <p className="admin-error" role="status">Para habilitar estos ajustes, primero aplicá la migración 0013 en la base de datos del entorno.</p>}
    <section className="admin-card"><h2>Entrega propia en Quilmes</h2>
      <StoreDeliverySettingsForm radiusKm={settings.localRadiusKm} feeArs={settings.localFeeArs} disabled={!settings.available}/>
      <p className="admin-help">El radio se calcula en línea recta desde el local, una vez que el servidor ubica la dirección. La tarifa se suma al total de la compra.</p>
    </section>
    <section className="admin-card"><h2>Envíos fuera de la zona</h2><p>Si MiCorreo está habilitado en este entorno, el checkout muestra su cotización para el código postal y el paquete. Los pedidos no se dan de alta automáticamente en Correo Argentino; eso requiere una acción explícita del administrador.</p></section>
  </div>;
}
