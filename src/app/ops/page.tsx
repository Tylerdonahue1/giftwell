import { OpsConsole } from "@/components/ops-console";
import { listAllOrders } from "@/lib/flow";

export const dynamic = "force-dynamic";

export default async function OpsPage() {
  const orders = await listAllOrders();
  return <OpsConsole orders={orders} />;
}
