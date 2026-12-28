const orders = new Map();
let nextId = 1;

export function addOrder(customer, amount) {
  const order = { id: nextId++, customer, amount, createdAt: new Date().toISOString() };
  orders.set(order.id, order);
  return order;
}

export const allOrders = () => [...orders.values()];
export const getOrder = (id) => orders.get(id);
export const removeOrder = (id) => orders.delete(id);
export const countOrders = () => orders.size;

addOrder("Acme Ltd", 120.5);
addOrder("Globex", 42);
