import { addHealthCheck } from "@metriquee/node";
import { countOrders } from "./orders.js";

// Healthy while the in-memory store has orders, Degraded when it is empty.
addHealthCheck(
  "order-store",
  () => {
    const orders = countOrders();
    return orders > 0
      ? { status: "Healthy", description: `${orders} orders in store`, data: { orders } }
      : { status: "Degraded", description: "Order store is empty" };
  },
  { intervalSeconds: 15 },
);

// An unreliable downstream: mostly healthy, sometimes degraded, now and then it throws (Unhealthy).
addHealthCheck(
  "flaky-dependency",
  async () => {
    const roll = Math.floor(Math.random() * 10);
    if (roll === 0) throw new Error("flaky-dependency: connection refused");
    if (roll <= 2) return { status: "Degraded", description: "flaky-dependency: slow responses" };
    return { status: "Healthy", description: "flaky-dependency: ok" };
  },
  { intervalSeconds: 20 },
);
