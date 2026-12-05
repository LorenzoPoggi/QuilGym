import { currentUser } from "@/lib/auth";
import { listUserSubscriptions } from "@/lib/monthly-subscriptions";
import { db } from "@/lib/db";
import { tableExists } from "@/lib/db/table-exists";

const headers = { "Cache-Control": "private, no-store" };
export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Ingresá a tu cuenta para ver tus packs." }, { status: 401, headers });
  if (!await tableExists(db, "monthly_subscriptions")) return Response.json({ subscriptions: [] }, { headers });
  return Response.json({ subscriptions: await listUserSubscriptions(user.id) }, { headers });
}

export async function POST() {
  return Response.json({ error: "El alta de packs mensuales todavía no está disponible." }, { status: 503, headers });
}
