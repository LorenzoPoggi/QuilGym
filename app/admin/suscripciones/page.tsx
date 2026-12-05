import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { monthlySubscriptionItems, monthlySubscriptions, users } from "@/lib/db/schema";
import { tableExists } from "@/lib/db/table-exists";
import "../../styles/admin-subscriptions.css";

export const metadata = { title: "Suscripciones | Administración QuilGym", robots: { index: false, follow: false } };

const money = (amount: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);
const date = (value: Date | null) => value ? new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: "America/Argentina/Buenos_Aires" }).format(value) : "A confirmar";
const statusLabel: Record<string, string> = { authorized: "Activa", pending: "Pendiente", paused: "Pausada", cancelled: "Cancelada", payment_failed: "Pago rechazado" };

export default async function AdminSubscriptionsPage() {
  const available = await tableExists(db, "monthly_subscriptions");
  const subscriptions = available ? await db.select({
    id: monthlySubscriptions.id, status: monthlySubscriptions.status, totalArs: monthlySubscriptions.totalArs,
    discountArs: monthlySubscriptions.discountArs, delivery: monthlySubscriptions.delivery, address: monthlySubscriptions.address,
    nextPaymentAt: monthlySubscriptions.nextPaymentAt, createdAt: monthlySubscriptions.createdAt,
    customerName: users.name, customerEmail: users.email,
  }).from(monthlySubscriptions).innerJoin(users, eq(monthlySubscriptions.userId, users.id)).orderBy(desc(monthlySubscriptions.createdAt)).limit(100) : [];
  const items = subscriptions.length ? await db.select({
    subscriptionId: monthlySubscriptionItems.subscriptionId, name: monthlySubscriptionItems.name,
    variantLabel: monthlySubscriptionItems.variantLabel, quantity: monthlySubscriptionItems.quantity,
  }).from(monthlySubscriptionItems).where(inArray(monthlySubscriptionItems.subscriptionId, subscriptions.map((row) => row.id))) : [];
  const active = subscriptions.filter((row) => row.status === "authorized");
  const pending = subscriptions.filter((row) => row.status === "pending" || row.status === "payment_failed");
  return <div className="admin-content admin-subscriptions">
    <header className="admin-page-head"><div><p className="admin-eyebrow">COMPRAS RECURRENTES</p><h1>Suscripciones</h1><p>Revisá los packs mensuales, sus importes y la modalidad de entrega de cada cliente.</p></div><span className="admin-subscriptions-badge">Vista preliminar</span></header>
    {!available ? <div className="admin-subscriptions-notice">La vista está lista. Los datos aparecerán después de aplicar la migración 0013 en la base de Preview de esta rama.</div> : <div className="admin-subscriptions-notice">Esta vista muestra los datos guardados. Los cobros y estados todavía no se sincronizan con Mercado Pago; no uses este listado para preparar entregas.</div>}
    <div className="admin-stats"><div><span>Suscripciones activas</span><strong>{active.length}</strong></div><div><span>Pendientes o con pago rechazado</span><strong>{pending.length}</strong></div><div><span>Importe mensual de packs activos</span><strong>{money(active.reduce((sum, row) => sum + row.totalArs, 0))}</strong></div></div>
    <section className="admin-subscriptions-list" aria-labelledby="admin-subscriptions-title"><div className="admin-subscriptions-list-head"><h2 id="admin-subscriptions-title">Packs registrados</h2><span>{subscriptions.length} mostrados</span></div>
      {subscriptions.length ? <div className="admin-subscriptions-rows">{subscriptions.map((row) => <article className="admin-subscription-row" key={row.id}>
        <div className="admin-subscription-customer"><strong>{row.customerName}</strong><span>{row.customerEmail}</span><small>Alta: {date(row.createdAt)}</small></div>
        <div className="admin-subscription-products"><strong>Productos</strong><p>{items.filter((item) => item.subscriptionId === row.id).map((item) => `${item.quantity} × ${item.name}${item.variantLabel ? ` · ${item.variantLabel}` : ""}`).join(", ") || "Sin productos registrados"}</p><small>{row.delivery === "pickup" ? "Retiro en Quilmes" : `${row.address?.street ?? "Domicilio"} ${row.address?.number ?? ""}, ${row.address?.city ?? ""}`}</small></div>
        <div className="admin-subscription-amount"><span className={`admin-subscription-status is-${row.status}`}>{statusLabel[row.status] ?? row.status}</span><strong>{money(row.totalArs)}/mes</strong><small>Ahorro: {money(row.discountArs)}</small><small>Próximo cobro: {date(row.nextPaymentAt)}</small></div>
      </article>)}</div> : <div className="admin-subscriptions-empty"><strong>Todavía no hay packs registrados</strong><p>Cuando se habilite el alta y un cliente autorice su pack, aparecerá acá.</p></div>}
    </section>
  </div>;
}
