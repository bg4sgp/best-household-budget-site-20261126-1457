// Hearthledger data layer: the household's categories, a realistic sample
// household used on first visit, and persistence in localStorage so the
// figures a visitor enters stay on their own device.

export const STORAGE_KEY = "hearthledger-v1";

// Expense and income categories. `kind` groups spending for the 50/30/20 view:
// needs (must-pay), wants (lifestyle), income (money in).
export const CATEGORIES = [
  { name: "Housing", kind: "needs", color: "#1b4332" },
  { name: "Groceries", kind: "needs", color: "#2d6a4f" },
  { name: "Utilities", kind: "needs", color: "#40916c" },
  { name: "Transport", kind: "needs", color: "#74c69d" },
  { name: "Health", kind: "needs", color: "#95d5b2" },
  { name: "Education", kind: "needs", color: "#b7e4c7" },
  { name: "Dining out", kind: "wants", color: "#d97706" },
  { name: "Shopping", kind: "wants", color: "#f59e0b" },
  { name: "Entertainment", kind: "wants", color: "#f5c04e" },
  { name: "Subscriptions", kind: "wants", color: "#e07a5f" },
  { name: "Salary", kind: "income", color: "#1e7d46" },
  { name: "Freelance", kind: "income", color: "#52b788" },
  { name: "Other income", kind: "income", color: "#95d5b2" },
];

export function categoryColor(name) {
  const found = CATEGORIES.find((c) => c.name === name);
  return found ? found.color : "#8a9a5b";
}

export function categoryKind(name) {
  const found = CATEGORIES.find((c) => c.name === name);
  return found ? found.kind : "wants";
}

export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.kind !== "income").map((c) => c.name);
export const INCOME_CATEGORIES = CATEGORIES.filter((c) => c.kind === "income").map((c) => c.name);

// Small deterministic PRNG so the sample household is the same on every
// first visit (stable screenshots, stable demo figures).
function makeRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function iso(year, month, day) {
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

// Builds six months of transactions for a fictional two-income household,
// ending in the current month, with nothing dated in the future.
function seedTransactions(today) {
  const rand = makeRandom(20261126);
  const txs = [];
  let n = 0;
  const add = (date, payee, category, amount, type) => {
    txs.push({ id: `seed-${++n}`, date, payee, category, amount: Math.round(amount * 100) / 100, type });
  };
  const jitter = (base, spread) => base + (rand() - 0.5) * 2 * spread;

  for (let back = 5; back >= 0; back--) {
    const d = new Date(today.getFullYear(), today.getMonth() - back, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const lastDay = new Date(y, m + 1, 0).getDate();
    const cap = back === 0 ? today.getDate() : lastDay;
    const on = (day, fn) => { if (day <= cap) fn(iso(y, m, day)); };

    // Income: two salaries, plus the odd freelance invoice.
    on(1, (date) => add(date, "Northwind Studio payroll", "Salary", 3850, "in"));
    on(15, (date) => add(date, "Harbor Clinic payroll", "Salary", 2940, "in"));
    if (back % 2 === 1) on(22, (date) => add(date, "Freelance design invoice", "Freelance", jitter(420, 90), "in"));

    // Fixed household costs.
    on(1, (date) => add(date, "Rent — Maple Street flat", "Housing", 1650, "out"));
    on(8, (date) => add(date, "Fiber internet", "Utilities", 59, "out"));
    on(12, (date) => add(date, "Electricity bill", "Utilities", jitter(116, 18), "out"));
    on(20, (date) => add(date, "Water & sewer", "Utilities", jitter(63, 6), "out"));
    on(18, (date) => add(date, "Mobile phones (2 lines)", "Utilities", 86, "out"));
    on(25, (date) => add(date, "Car insurance", "Transport", 142, "out"));
    on(5, (date) => add(date, "Streaming bundle", "Subscriptions", 23, "out"));
    on(15, (date) => add(date, "Gym membership", "Health", 38, "out"));

    // Weekly groceries.
    for (const day of [3, 10, 17, 24]) {
      on(day, (date) => add(date, "FreshMart groceries", "Groceries", jitter(152, 26), "out"));
    }
    // Fuel and transit, a couple of times a month.
    on(6, (date) => add(date, "Fuel — Route 9 station", "Transport", jitter(58, 9), "out"));
    on(19, (date) => add(date, "Transit passes", "Transport", 74, "out"));
    // Eating out and small treats.
    on(9, (date) => add(date, "Trattoria Luna", "Dining out", jitter(64, 12), "out"));
    on(21, (date) => add(date, "Burger Barn (family night)", "Dining out", jitter(47, 8), "out"));
    on(14, (date) => add(date, "Cinema tickets", "Entertainment", 36, "out"));
    on(11, (date) => add(date, "Pharmacy", "Health", jitter(28, 9), "out"));
    on(16, (date) => add(date, "School supplies", "Education", jitter(41, 10), "out"));
    on(23, (date) => add(date, "Household goods — Target", "Shopping", jitter(88, 22), "out"));
    if (back === 3) on(13, (date) => add(date, "Car service & tyres", "Transport", 312, "out"));
    if (back === 2) on(7, (date) => add(date, "Birthday gifts", "Shopping", 96, "out"));
    if (back === 1) on(26, (date) => add(date, "Dentist check-ups", "Health", 120, "out"));
  }
  return txs.sort((a, b) => (a.date < b.date ? 1 : -1));
}

function seedState(today) {
  return {
    version: 1,
    household: "The Maple Street household",
    transactions: seedTransactions(today),
    budgets: {
      Housing: 1700, Groceries: 650, Utilities: 280, Transport: 320,
      Health: 160, Education: 120, "Dining out": 220, Shopping: 200,
      Entertainment: 110, Subscriptions: 60,
    },
    goals: [
      { id: "goal-1", name: "Emergency fund", target: 12000, saved: 7350, monthly: 400, note: "Three months of essentials, kept in the instant-access account." },
      { id: "goal-2", name: "Summer holiday", target: 3600, saved: 1420, monthly: 220, note: "Train trip and a week by the coast next July." },
      { id: "goal-3", name: "New boiler", target: 2800, saved: 2650, monthly: 150, note: "The old one is on its last winter — nearly there." },
      { id: "goal-4", name: "Kids' bikes & kit", target: 600, saved: 180, monthly: 60, note: "Two bikes before the spring term." },
    ],
    bills: [
      { id: "bill-1", name: "Rent — Maple Street flat", amount: 1650, dueDay: 1, category: "Housing", paid: true },
      { id: "bill-2", name: "Streaming bundle", amount: 23, dueDay: 5, category: "Subscriptions", paid: true },
      { id: "bill-3", name: "Fiber internet", amount: 59, dueDay: 8, category: "Utilities", paid: true },
      { id: "bill-4", name: "Electricity bill", amount: 118, dueDay: 12, category: "Utilities", paid: false },
      { id: "bill-5", name: "Gym membership", amount: 38, dueDay: 15, category: "Health", paid: false },
      { id: "bill-6", name: "Mobile phones (2 lines)", amount: 86, dueDay: 18, category: "Utilities", paid: false },
      { id: "bill-7", name: "Water & sewer", amount: 64, dueDay: 20, category: "Utilities", paid: false },
      { id: "bill-8", name: "Car insurance", amount: 142, dueDay: 25, category: "Transport", paid: false },
    ],
    nextId: 1000,
  };
}

let state = null;

export function getState() {
  if (state) return state;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 1 && Array.isArray(parsed.transactions)) {
        state = parsed;
        return state;
      }
    }
  } catch {
    // Corrupt or unavailable storage: fall through to the sample household.
  }
  state = seedState(new Date());
  saveState();
  return state;
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the site still works for this visit.
  }
}

export function resetState() {
  state = seedState(new Date());
  saveState();
  return state;
}

function freshId(prefix) {
  state.nextId += 1;
  return `${prefix}-${state.nextId}`;
}

export function addTransaction({ date, payee, category, amount, type }) {
  const tx = { id: freshId("tx"), date, payee, category, amount: Math.abs(amount), type };
  state.transactions.unshift(tx);
  state.transactions.sort((a, b) => (a.date < b.date ? 1 : -1));
  saveState();
  return tx;
}

export function deleteTransaction(id) {
  state.transactions = state.transactions.filter((t) => t.id !== id);
  saveState();
}

export function setBudget(category, amount) {
  state.budgets[category] = Math.max(0, amount);
  saveState();
}

export function addGoal({ name, target, saved, monthly, note }) {
  const goal = { id: freshId("goal"), name, target, saved, monthly, note: note || "" };
  state.goals.push(goal);
  saveState();
  return goal;
}

export function addToGoal(id, amount) {
  const goal = state.goals.find((g) => g.id === id);
  if (goal) {
    goal.saved = Math.min(goal.target, goal.saved + Math.abs(amount));
    saveState();
  }
  return goal;
}

export function deleteGoal(id) {
  state.goals = state.goals.filter((g) => g.id !== id);
  saveState();
}

export function addBill({ name, amount, dueDay, category }) {
  const bill = { id: freshId("bill"), name, amount: Math.abs(amount), dueDay, category, paid: false };
  state.bills.push(bill);
  state.bills.sort((a, b) => a.dueDay - b.dueDay);
  saveState();
  return bill;
}

export function toggleBillPaid(id) {
  const bill = state.bills.find((b) => b.id === id);
  if (bill) {
    bill.paid = !bill.paid;
    saveState();
  }
  return bill;
}

export function deleteBill(id) {
  state.bills = state.bills.filter((b) => b.id !== id);
  saveState();
}
