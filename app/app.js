// Hearthledger entry point: hash routing between the six pages, and the
// event wiring that makes every control do what it says. Rendering lives
// in views.js; state and persistence live in data.js.

import {
  getState, resetState, addTransaction, deleteTransaction, setBudget,
  addGoal, addToGoal, deleteGoal, addBill, toggleBillPaid, deleteBill,
} from "./data.js";
import { debtPayoff, fmtMoney } from "./money.js";
import {
  renderOverview, renderTransactions, renderBudgets,
  renderGoals, renderBills, renderInsights,
} from "./views.js";

const viewEl = document.getElementById("view");

const ROUTES = {
  "": { nav: "overview", title: "Overview", render: (state) => renderOverview(state) },
  "/": { nav: "overview", title: "Overview", render: (state) => renderOverview(state) },
  "/transactions": { nav: "transactions", title: "Transactions", render: (state, params) => renderTransactions(state, params) },
  "/budgets": { nav: "budgets", title: "Budgets", render: (state) => renderBudgets(state) },
  "/goals": { nav: "goals", title: "Goals", render: (state) => renderGoals(state) },
  "/bills": { nav: "bills", title: "Bills", render: (state) => renderBills(state) },
  "/insights": { nav: "insights", title: "Insights", render: (state) => renderInsights(state) },
};

function parseHash() {
  const raw = location.hash.replace(/^#/, "");
  const [path, query = ""] = raw.split("?");
  return { path: path || "/", params: new URLSearchParams(query) };
}

function render() {
  const { path, params } = parseHash();
  const route = ROUTES[path] || ROUTES["/"];
  viewEl.innerHTML = route.render(getState(), params);
  document.title = `${route.title} — Hearthledger`;
  for (const link of document.querySelectorAll("[data-nav]")) {
    if (link.dataset.nav === route.nav) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (route.nav === "insights") updateDebtCalc();
  window.scrollTo({ top: 0 });
}

// --- Calculators (live, no re-render) -------------------------------------
function updateDebtCalc() {
  const balanceEl = document.getElementById("debt-balance");
  const aprEl = document.getElementById("debt-apr");
  const paymentEl = document.getElementById("debt-payment");
  const out = document.getElementById("debt-result");
  if (!balanceEl || !aprEl || !paymentEl || !out) return;
  const balance = parseFloat(balanceEl.value) || 0;
  const apr = parseFloat(aprEl.value) || 0;
  const payment = parseFloat(paymentEl.value) || 0;
  if (balance <= 0) {
    out.className = "notice good";
    out.textContent = "No balance — nothing to pay off. Nice.";
    return;
  }
  const result = debtPayoff(balance, apr, payment);
  if (!result) {
    out.className = "notice bad";
    out.textContent = `At ${fmtMoney(payment)} a month the payment does not beat the interest on ${fmtMoney(balance)} at ${apr}% APR — the balance would grow. Raise the payment above ${fmtMoney(balance * (apr / 100 / 12))} a month to start clearing it.`;
    return;
  }
  const years = Math.floor(result.months / 12);
  const months = result.months % 12;
  const span = years > 0 ? `${years} year${years === 1 ? "" : "s"}${months ? ` and ${months} month${months === 1 ? "" : "s"}` : ""}` : `${result.months} month${result.months === 1 ? "" : "s"}`;
  out.className = "notice good";
  out.textContent = `Debt-free in ${span} (${result.months} payments). Total interest ${fmtMoney(result.interest)}, total paid ${fmtMoney(result.total)}.`;
}

function updateEmergencyCalc(slider) {
  const months = parseInt(slider.value, 10) || 3;
  const avg = parseFloat(slider.dataset.avg) || 0;
  const monthsOut = document.getElementById("ef-months-out");
  const target = document.getElementById("ef-target");
  const gap = document.getElementById("ef-gap");
  if (monthsOut) monthsOut.textContent = String(months);
  if (target) target.textContent = fmtMoney(avg * months);
  if (gap) {
    const goal = getState().goals.find((g) => /emergency/i.test(g.name));
    const saved = goal ? goal.saved : 0;
    gap.textContent = fmtMoney(Math.max(0, avg * months - saved));
  }
}

// --- Forms ------------------------------------------------------------------
function formNumber(data, name, fallback = 0) {
  const value = parseFloat(data.get(name));
  return Number.isFinite(value) ? value : fallback;
}

function handleSubmit(event) {
  const form = event.target.closest("form[data-form]");
  if (!form) return;
  event.preventDefault();
  const data = new FormData(form);
  const kind = form.dataset.form;

  if (kind === "add-transaction") {
    addTransaction({
      date: data.get("date"),
      payee: String(data.get("payee") || "").trim(),
      category: data.get("category"),
      amount: formNumber(data, "amount"),
      type: data.get("type") === "in" ? "in" : "out",
    });
    render();
  } else if (kind === "filter-transactions") {
    const params = new URLSearchParams();
    for (const name of ["q", "month", "cat", "type"]) {
      const value = String(data.get(name) || "").trim();
      if (value) params.set(name, value);
    }
    location.hash = `#/transactions${params.toString() ? `?${params}` : ""}`;
  } else if (kind === "set-budget") {
    setBudget(form.dataset.cat, formNumber(data, "amount"));
    render();
  } else if (kind === "add-goal") {
    addGoal({
      name: String(data.get("name") || "").trim(),
      target: formNumber(data, "target"),
      saved: formNumber(data, "saved"),
      monthly: formNumber(data, "monthly"),
      note: String(data.get("note") || "").trim(),
    });
    render();
  } else if (kind === "add-to-goal") {
    addToGoal(form.dataset.id, formNumber(data, "amount"));
    render();
  } else if (kind === "add-bill") {
    addBill({
      name: String(data.get("name") || "").trim(),
      amount: formNumber(data, "amount"),
      dueDay: Math.min(31, Math.max(1, Math.round(formNumber(data, "dueDay", 1)))),
      category: data.get("category"),
    });
    render();
  } else if (kind === "debt-calc") {
    updateDebtCalc();
  }
}

// --- Buttons ------------------------------------------------------------------
function handleClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, id } = button.dataset;
  if (action === "delete-tx") deleteTransaction(id);
  else if (action === "delete-goal") deleteGoal(id);
  else if (action === "toggle-bill") toggleBillPaid(id);
  else if (action === "delete-bill") deleteBill(id);
  else return;
  render();
}

function handleInput(event) {
  const el = event.target;
  if (el.dataset.calc === "debt") updateDebtCalc();
  else if (el.dataset.calc === "emergency") updateEmergencyCalc(el);
}

document.addEventListener("submit", handleSubmit);
document.addEventListener("click", handleClick);
document.addEventListener("input", handleInput);
window.addEventListener("hashchange", render);

document.getElementById("reset-data").addEventListener("click", () => {
  resetState();
  render();
});

render();
