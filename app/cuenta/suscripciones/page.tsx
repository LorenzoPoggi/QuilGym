import { AccountShell } from "@/components/account-shell";
import { requireAccountUser } from "@/lib/account-page";
import { listUserSubscriptions } from "@/lib/monthly-subscriptions";
import { MonthlySubscriptionsView } from "@/components/monthly-subscriptions-view";
import { getAllProducts } from "@/lib/catalog";
import { db } from "@/lib/db";
import { tableExists } from "@/lib/db/table-exists";
import "@/app/styles/monthly-subscriptions.css";

export const metadata = { title: "Packs mensuales | QuilGym", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function MonthlySubscriptionsPage() {
  const user = await requireAccountUser();
  const [catalog, available] = await Promise.all([getAllProducts(), tableExists(db, "monthly_subscriptions")]);
  const subscriptions = available ? await listUserSubscriptions(user.id) : [];
  return <AccountShell user={user} active="/cuenta/suscripciones"><div className="monthly-head"><div><p className="eyebrow">TU RUTINA, SIN OLVIDOS</p><h1>Packs mensuales</h1><p>Elegí lo que consumís cada mes y mirá cuánto ahorrarías con un pack mensual. El alta todavía está en preparación.</p></div><span className="monthly-discount">10% de ahorro</span></div><MonthlySubscriptionsView products={catalog.filter((p) => p.inStock)} initialSubscriptions={subscriptions.map((s) => ({ id:s.id, status:s.status, totalArs:s.totalArs, discountArs:s.discountArs, delivery:s.delivery, nextPaymentAt:s.nextPaymentAt?.toISOString() ?? null, items:s.items.map((i) => ({ name:i.name, variantLabel:i.variantLabel, quantity:i.quantity })) }))}/></AccountShell>;
}
