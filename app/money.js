// Money and calendar helpers: formatting, month arithmetic, and the
// aggregations every page reads (totals, category sums, 50/30/20 split).

import { categoryKind } from "./data.js";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const usdCents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function fmtMoney(amount) {
  return usd.format(Math.round(amount));
}

export function fmtMoneyCents(amount) {
  return usdCents.format(amount);
}

export function fmtPercent(part, whole) {
  if (!whole) return "0%";
  return `${Math.round((part / whole) * 100)}%`;
}

export function monthKey(dateStr) {
  return dateStr.slice(0, 7); // YYYY-MM
}

export function currentMonthKey(today = new Date()) {
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  return `${today.getFullYear()}-${mm}`;
}

export function monthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export function shortMonthLabel(key) {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-US", { month: "short" });
}

export function prettyDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    month: "short", day: "numeric", year: "numeric",
  });
}

// The last `count` month keys ending with the current month, oldest first.
export function lastMonths(count, today = new Date()) {
  const keys = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    keys.push(currentMonthKey(d));
  }
  return keys;
}

export function inMonth(txs, key) {
  return txs.filter((t) => monthKey(t.date) === key);
}

export function sumType(txs, type) {
  return txs.filter((t) => t.type === type).reduce((acc, t) => acc + t.amount, 0);
}

// Map of category -> total spent (expenses only) for the given transactions.
export function spendingByCategory(txs) {
  const map = new Map();
  for (const t of txs) {
    if (t.type !== "out") continue;
    map.set(t.category, (map.get(t.category) || 0) + t.amount);
  }
  return [...map.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}

// Income vs spending per month, for the cash-flow chart.
export function monthlyFlow(txs, keys) {
  return keys.map((key) => {
    const rows = inMonth(txs, key);
    return { key, income: sumType(rows, "in"), spending: sumType(rows, "out") };
  });
}

// The 50/30/20 split of one month: needs and wants as spending, whatever
// income is left over counts as savings.
export function ruleSplit(txs, key) {
  const rows = inMonth(txs, key);
  const income = sumType(rows, "in");
  let needs = 0;
  let wants = 0;
  for (const t of rows) {
    if (t.type !== "out") continue;
    if (categoryKind(t.category) === "needs") needs += t.amount;
    else wants += t.amount;
  }
  const savings = Math.max(0, income - needs - wants);
  return { income, needs, wants, savings };
}

// Average monthly spending across the given months (for the emergency-fund
// calculator and goal projections).
export function averageMonthlySpending(txs, keys) {
  if (!keys.length) return 0;
  const total = keys.reduce((acc, key) => acc + sumType(inMonth(txs, key), "out"), 0);
  return total / keys.length;
}

// Whole months until a goal is funded at its monthly contribution.
export function monthsToGoal(goal) {
  const left = goal.target - goal.saved;
  if (left <= 0) return 0;
  if (!goal.monthly || goal.monthly <= 0) return null;
  return Math.ceil(left / goal.monthly);
}

export function goalFinishLabel(goal, today = new Date()) {
  const months = monthsToGoal(goal);
  if (months === 0) return "Funded";
  if (months === null) return "Set a monthly amount";
  const d = new Date(today.getFullYear(), today.getMonth() + months, 1);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// Debt payoff: months and total interest for a fixed monthly payment.
export function debtPayoff(balance, aprPercent, payment) {
  const r = aprPercent / 100 / 12;
  if (balance <= 0) return { months: 0, interest: 0, total: 0 };
  if (payment <= balance * r) return null; // payment never beats the interest
  let bal = balance;
  let months = 0;
  let interest = 0;
  while (bal > 0 && months < 1200) {
    const due = bal * r;
    interest += due;
    bal = bal + due - payment;
    months += 1;
  }
  return { months, interest, total: balance + interest };
}

export function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
