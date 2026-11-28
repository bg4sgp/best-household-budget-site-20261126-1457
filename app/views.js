// Page renderers. Each function takes the household state (and route
// params where relevant) and returns the HTML for one page. All figures
// are computed from the state, so every number on screen is real.

import {
  CATEGORIES, EXPENSE_CATEGORIES, INCOME_CATEGORIES, categoryColor,
} from "./data.js";
import {
  fmtMoney, fmtMoneyCents, fmtPercent, currentMonthKey, monthLabel,
  prettyDate, lastMonths, inMonth, sumType, spendingByCategory,
  monthlyFlow, ruleSplit, averageMonthlySpending, goalFinishLabel,
  escapeHtml,
} from "./money.js";
import { donutChart, cashflowChart, splitBar, progressRing } from "./charts.js";

function statCard(label, value, note, cls = "") {
  return `<section class="card stat ${cls}">
    <div class="stat-label">${label}</div>
    <div class="stat-value">${value}</div>
    <div class="stat-note">${note}</div>
  </section>`;
}

function barClass(spent, budget) {
  if (budget > 0 && spent > budget) return "over";
  if (budget > 0 && spent / budget >= 0.85) return "near";
  return "";
}

function budgetRow(category, spent, budget) {
  const pct = budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
  const left = budget - spent;
  const sub = left >= 0
    ? `${fmtMoney(left)} left of ${fmtMoney(budget)}`
    : `<strong>${fmtMoney(-left)} over</strong> the ${fmtMoney(budget)} budget`;
  return `<div class="bar-row">
    <div class="bar-top"><span>${escapeHtml(category)}</span><strong>${fmtMoney(spent)}</strong></div>
    <div class="bar" role="img" aria-label="${escapeHtml(category)}: ${fmtMoney(spent)} spent of ${fmtMoney(budget)} budget"><span class="${barClass(spent, budget)}" style="width:${pct.toFixed(1)}%"></span></div>
    <div class="bar-sub">${sub}</div>
  </div>`;
}

function categoryOptions(selected, kinds) {
  return CATEGORIES
    .filter((c) => kinds.includes(c.kind))
    .map((c) => `<option value="${escapeHtml(c.name)}"${c.name === selected ? " selected" : ""}>${escapeHtml(c.name)}</option>`)
    .join("");
}

function dueLabel(bill, today) {
  const day = today.getDate();
  if (bill.paid) return "Paid this month";
  if (bill.dueDay === day) return "Due today";
  if (bill.dueDay > day) return `Due in ${bill.dueDay - day} day${bill.dueDay - day === 1 ? "" : "s"}`;
  return `Was due on the ${bill.dueDay}th`;
}

// ---------------------------------------------------------------- Overview
export function renderOverview(state) {
  const today = new Date();
  const key = currentMonthKey(today);
  const rows = inMonth(state.transactions, key);
  const income = sumType(rows, "in");
  const spending = sumType(rows, "out");
  const left = income - spending;
  const savingsRate = income > 0 ? Math.round((left / income) * 100) : 0;

  const keys = lastMonths(6, today);
  const prevKey = keys[keys.length - 2];
  const prevSpending = sumType(inMonth(state.transactions, prevKey), "out");
  const spendDelta = prevSpending > 0 ? Math.round(((spending - prevSpending) / prevSpending) * 100) : 0;
  const spendNote = spendDelta <= 0
    ? `<span class="up">${Math.abs(spendDelta)}% less</span> than ${monthLabel(prevKey).split(" ")[0]} so far`
    : `<span class="down">${spendDelta}% more</span> than ${monthLabel(prevKey).split(" ")[0]}`;

  const flow = monthlyFlow(state.transactions, keys);
  const byCat = spendingByCategory(rows);
  const topSlices = byCat.slice(0, 6).map((c) => ({ label: c.category, value: c.total, color: categoryColor(c.category) }));
  const rest = byCat.slice(6).reduce((acc, c) => acc + c.total, 0);
  if (rest > 0) topSlices.push({ label: "Everything else", value: rest, color: "#c9c2ae" });

  const budgetRows = EXPENSE_CATEGORIES
    .map((cat) => ({
      cat,
      spent: byCat.find((c) => c.category === cat)?.total || 0,
      budget: state.budgets[cat] || 0,
    }))
    .filter((r) => r.budget > 0)
    .sort((a, b) => b.spent / b.budget - a.spent / a.budget)
    .slice(0, 5);

  const upcoming = [...state.bills]
    .filter((b) => !b.paid)
    .sort((a, b) => a.dueDay - b.dueDay)
    .slice(0, 4);

  const goalsByProgress = [...state.goals]
    .sort((a, b) => b.saved / b.target - a.saved / a.target)
    .slice(0, 3);

  return `
  <div class="page-head">
    <h1>${monthLabel(key)} at a glance</h1>
    <p>${escapeHtml(state.household)} — money in, money out, and what is left to plan with. Every figure below comes from the transactions on this device.</p>
  </div>

  <div class="grid grid-4">
    ${statCard("Money in", fmtMoney(income), `${rows.filter((t) => t.type === "in").length} income entries this month`, "stat-good")}
    ${statCard("Money out", fmtMoney(spending), spendNote, "stat-accent")}
    ${statCard("Left to budget", fmtMoney(left), left >= 0 ? "Still unassigned — give it a job" : "Spending is ahead of income this month")}
    ${statCard("Savings rate", `${savingsRate}%`, savingsRate >= 20 ? "At or above the 20% guideline" : "Guideline is 20% of income")}
  </div>

  <div class="grid grid-main mt">
    <section class="card">
      <h2>Cash flow, last six months</h2>
      <p class="sub">Income against spending, month by month.</p>
      ${cashflowChart(flow)}
      <div class="legend">
        <span><span class="swatch" style="background:#2d6a4f"></span>Income</span>
        <span><span class="swatch" style="background:#f59e0b"></span>Spending</span>
      </div>
    </section>
    <section class="card">
      <h2>Where it went</h2>
      <p class="sub">Spending by category, ${monthLabel(key)}.</p>
      ${donutChart(topSlices, fmtMoney(spending), "spent")}
      <ul class="plain-list">
        ${byCat.slice(0, 5).map((c) => `<li><span class="li-main"><span class="li-title">${escapeHtml(c.category)}</span></span><span class="li-side">${fmtMoney(c.total)} · ${fmtPercent(c.total, spending)}</span></li>`).join("")}
      </ul>
    </section>
  </div>

  <div class="grid grid-3 mt">
    <section class="card">
      <h2>Budgets to watch</h2>
      <p class="sub">Closest to their monthly limit.</p>
      ${budgetRows.map((r) => budgetRow(r.cat, r.spent, r.budget)).join("")}
      <p><a class="card-link" href="#/budgets">All category budgets →</a></p>
    </section>
    <section class="card">
      <h2>Bills coming up</h2>
      <p class="sub">Unpaid bills for this month.</p>
      <ul class="plain-list">
        ${upcoming.length ? upcoming.map((b) => `<li>
          <span class="li-main"><span class="li-title">${escapeHtml(b.name)}</span><br><span class="li-sub">${dueLabel(b, today)} · ${escapeHtml(b.category)}</span></span>
          <span class="li-side">${fmtMoney(b.amount)}</span>
        </li>`).join("") : `<li><span class="li-main"><span class="li-title">All bills paid</span><br><span class="li-sub">Nothing left due this month.</span></span></li>`}
      </ul>
      <p><a class="card-link" href="#/bills">Manage bills →</a></p>
    </section>
    <section class="card">
      <h2>Savings goals</h2>
      <p class="sub">Closest to the finish line first.</p>
      ${goalsByProgress.map((g) => `<div class="bar-row">
        <div class="bar-top"><span>${escapeHtml(g.name)}</span><strong>${fmtMoney(g.saved)} / ${fmtMoney(g.target)}</strong></div>
        <div class="bar"><span style="width:${Math.min(100, (g.saved / g.target) * 100).toFixed(1)}%"></span></div>
        <div class="bar-sub">On track for ${goalFinishLabel(g, today)}</div>
      </div>`).join("")}
      <p><a class="card-link" href="#/goals">All savings goals →</a></p>
    </section>
  </div>`;
}

// ------------------------------------------------------------ Transactions
export function renderTransactions(state, params) {
  const today = new Date();
  const keys = lastMonths(6, today);
  const month = params.get("month") || currentMonthKey(today);
  const cat = params.get("cat") || "";
  const type = params.get("type") || "";
  const q = (params.get("q") || "").trim().toLowerCase();

  let rows = state.transactions;
  if (month !== "all") rows = inMonth(rows, month);
  if (cat) rows = rows.filter((t) => t.category === cat);
  if (type) rows = rows.filter((t) => t.type === type);
  if (q) rows = rows.filter((t) => t.payee.toLowerCase().includes(q) || t.category.toLowerCase().includes(q));

  const inTotal = sumType(rows, "in");
  const outTotal = sumType(rows, "out");
  const todayIso = today.toISOString().slice(0, 10);

  return `
  <div class="page-head">
    <h1>Transactions</h1>
    <p>Every pound in and out, in one ledger. Add what you spend as you go — the overview, budgets and charts update themselves.</p>
  </div>

  <section class="card">
    <h2>Add a transaction</h2>
    <p class="sub">Salary, a grocery run, the plumber — if money moved, it goes here.</p>
    <form data-form="add-transaction">
      <div class="fields">
        <div class="field"><label for="tx-date">Date</label><input id="tx-date" name="date" type="date" value="${todayIso}" required></div>
        <div class="field"><label for="tx-payee">Payee / description</label><input id="tx-payee" name="payee" type="text" placeholder="e.g. FreshMart groceries" required maxlength="80"></div>
        <div class="field"><label for="tx-type">Type</label>
          <select id="tx-type" name="type">
            <option value="out" selected>Money out</option>
            <option value="in">Money in</option>
          </select>
        </div>
        <div class="field"><label for="tx-category">Category</label>
          <select id="tx-category" name="category">${categoryOptions("Groceries", ["needs", "wants", "income"])}</select>
        </div>
        <div class="field"><label for="tx-amount">Amount ($)</label><input id="tx-amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required></div>
      </div>
      <div class="form-actions"><button type="submit">Add transaction</button></div>
    </form>
  </section>

  <section class="card mt">
    <h2>Ledger</h2>
    <p class="sub">${rows.length} transactions · in ${fmtMoney(inTotal)} · out ${fmtMoney(outTotal)} · net ${fmtMoney(inTotal - outTotal)}</p>
    <form class="toolbar" data-form="filter-transactions" role="search">
      <div class="field"><label for="f-q">Search</label><input id="f-q" name="q" type="search" value="${escapeHtml(params.get("q") || "")}" placeholder="Payee or category"></div>
      <div class="field narrow"><label for="f-month">Month</label>
        <select id="f-month" name="month">
          <option value="all"${month === "all" ? " selected" : ""}>All months</option>
          ${keys.map((k) => `<option value="${k}"${k === month ? " selected" : ""}>${monthLabel(k)}</option>`).join("")}
        </select>
      </div>
      <div class="field narrow"><label for="f-cat">Category</label>
        <select id="f-cat" name="cat">
          <option value="">All categories</option>
          ${categoryOptions(cat, ["needs", "wants", "income"])}
        </select>
      </div>
      <div class="field narrow"><label for="f-type">Type</label>
        <select id="f-type" name="type">
          <option value=""${type === "" ? " selected" : ""}>In and out</option>
          <option value="in"${type === "in" ? " selected" : ""}>Money in</option>
          <option value="out"${type === "out" ? " selected" : ""}>Money out</option>
        </select>
      </div>
      <div class="field narrow"><label aria-hidden="true">&nbsp;</label><button type="submit" class="secondary">Filter</button></div>
    </form>
    ${rows.length ? `<table>
      <thead><tr><th scope="col">Date</th><th scope="col">Payee</th><th scope="col" class="hide-phone">Category</th><th scope="col" class="num">Amount</th><th scope="col"><span class="hide-phone">Actions</span></th></tr></thead>
      <tbody>
        ${rows.map((t) => `<tr>
          <td>${prettyDate(t.date)}</td>
          <td>${escapeHtml(t.payee)}</td>
          <td class="hide-phone"><span class="tag">${escapeHtml(t.category)}</span></td>
          <td class="num ${t.type === "in" ? "amount-in" : "amount-out"}">${t.type === "in" ? "+" : "−"}${fmtMoneyCents(t.amount)}</td>
          <td><button type="button" class="small danger" data-action="delete-tx" data-id="${t.id}" aria-label="Delete ${escapeHtml(t.payee)}">Delete</button></td>
        </tr>`).join("")}
      </tbody>
    </table>` : `<p class="notice">No transactions match those filters. Try a wider month or clear the search.</p>`}
  </section>`;
}

// ----------------------------------------------------------------- Budgets
export function renderBudgets(state) {
  const today = new Date();
  const key = currentMonthKey(today);
  const rows = inMonth(state.transactions, key);
  const byCat = spendingByCategory(rows);
  const spentOf = (cat) => byCat.find((c) => c.category === cat)?.total || 0;
  const split = ruleSplit(state.transactions, key);
  const totalBudget = EXPENSE_CATEGORIES.reduce((acc, c) => acc + (state.budgets[c] || 0), 0);
  const totalSpent = sumType(rows, "out");

  const splitStat = (label, value, targetPct) => {
    const pct = split.income > 0 ? Math.round((value / split.income) * 100) : 0;
    const verdict = pct <= targetPct ? "within the guideline" : "above the guideline";
    return `<div><div class="stat-label">${label}</div><div class="stat-value" style="font-size:24px">${pct}%</div><div class="stat-note">${fmtMoney(value)} · target ${targetPct}% — ${verdict}</div></div>`;
  };

  return `
  <div class="page-head">
    <h1>Category budgets</h1>
    <p>A monthly ceiling for each kind of spending, checked against what actually left the account in ${monthLabel(key)}. Change a ceiling and the bars follow.</p>
  </div>

  <section class="card">
    <h2>The 50/30/20 check</h2>
    <p class="sub">A common rule of thumb: about 50% of take-home pay to needs, 30% to wants, 20% to savings. Here is this household against it.</p>
    ${splitBar(split)}
    <div class="grid grid-3 mt">
      ${splitStat("Needs", split.needs, 50)}
      ${splitStat("Wants", split.wants, 30)}
      ${splitStat("Savings", split.savings, 20)}
    </div>
    <p class="mt"><a class="card-link" href="#/insights">How the 50/30/20 rule works →</a></p>
  </section>

  <section class="card mt">
    <h2>${monthLabel(key)} budgets</h2>
    <p class="sub">Total budgeted ${fmtMoney(totalBudget)} · spent so far ${fmtMoney(totalSpent)} · income ${fmtMoney(split.income)}.</p>
    ${EXPENSE_CATEGORIES.map((cat) => {
      const spent = spentOf(cat);
      const budget = state.budgets[cat] || 0;
      return `<div class="grid grid-main" style="align-items:end;gap:12px">
        <div>${budgetRow(cat, spent, budget)}</div>
        <form data-form="set-budget" data-cat="${escapeHtml(cat)}" style="display:flex;gap:8px;align-items:end">
          <div class="field" style="flex:1"><label for="budget-${escapeHtml(cat)}">Monthly budget ($)</label>
          <input id="budget-${escapeHtml(cat)}" name="amount" type="number" min="0" step="10" value="${budget}"></div>
          <button type="submit" class="secondary small">Set</button>
        </form>
      </div>`;
    }).join("")}
  </section>`;
}

// ------------------------------------------------------------------- Goals
export function renderGoals(state) {
  const today = new Date();
  const totalSaved = state.goals.reduce((acc, g) => acc + g.saved, 0);
  const totalTarget = state.goals.reduce((acc, g) => acc + g.target, 0);
  const totalMonthly = state.goals.reduce((acc, g) => acc + (g.monthly || 0), 0);

  return `
  <div class="page-head">
    <h1>Savings goals</h1>
    <p>Named pots for named purposes. A goal with a date and a monthly amount beats a vague intention to "save more".</p>
  </div>

  <div class="grid grid-3">
    ${statCard("Saved across all goals", fmtMoney(totalSaved), `of ${fmtMoney(totalTarget)} in targets`, "stat-good")}
    ${statCard("Going in monthly", fmtMoney(totalMonthly), "Across every goal, every month", "stat-accent")}
    ${statCard("Goals funded", `${state.goals.filter((g) => g.saved >= g.target).length} of ${state.goals.length}`, "Fully funded pots")}
  </div>

  <div class="grid grid-2 mt">
    ${state.goals.map((g) => {
      const pct = g.target > 0 ? (g.saved / g.target) * 100 : 0;
      const funded = g.saved >= g.target;
      return `<section class="card">
        <div class="ring-wrap">
          ${progressRing(pct)}
          <div>
            <h2>${escapeHtml(g.name)}</h2>
            <p class="sub">${escapeHtml(g.note || "")}</p>
            <p><strong>${fmtMoney(g.saved)}</strong> of ${fmtMoney(g.target)} · ${fmtMoney(g.monthly)}/month<br>
            ${funded ? `<span class="tag">Funded</span>` : `On track for <strong>${goalFinishLabel(g, today)}</strong>`}</p>
          </div>
        </div>
        <form data-form="add-to-goal" data-id="${g.id}" class="mt" style="display:flex;gap:8px;align-items:end">
          <div class="field" style="flex:1"><label for="add-${g.id}">Add money ($)</label>
          <input id="add-${g.id}" name="amount" type="number" min="1" step="1" placeholder="50"></div>
          <button type="submit" class="secondary small">Add</button>
          <button type="button" class="small danger" data-action="delete-goal" data-id="${g.id}">Remove</button>
        </form>
      </section>`;
    }).join("")}
  </div>

  <section class="card mt">
    <h2>Start a new goal</h2>
    <p class="sub">A holiday, a repair fund, a deposit — name it, price it, date it.</p>
    <form data-form="add-goal">
      <div class="fields">
        <div class="field"><label for="goal-name">Goal name</label><input id="goal-name" name="name" type="text" placeholder="e.g. New washing machine" required maxlength="60"></div>
        <div class="field"><label for="goal-target">Target ($)</label><input id="goal-target" name="target" type="number" min="1" step="1" placeholder="800" required></div>
        <div class="field"><label for="goal-saved">Already saved ($)</label><input id="goal-saved" name="saved" type="number" min="0" step="1" value="0"></div>
        <div class="field"><label for="goal-monthly">Monthly amount ($)</label><input id="goal-monthly" name="monthly" type="number" min="0" step="1" placeholder="75"></div>
        <div class="field"><label for="goal-note">Note (optional)</label><input id="goal-note" name="note" type="text" placeholder="What is it for?" maxlength="120"></div>
      </div>
      <div class="form-actions"><button type="submit">Add goal</button></div>
    </form>
  </section>`;
}

// ------------------------------------------------------------------- Bills
export function renderBills(state) {
  const today = new Date();
  const sorted = [...state.bills].sort((a, b) => a.dueDay - b.dueDay);
  const total = sorted.reduce((acc, b) => acc + b.amount, 0);
  const paid = sorted.filter((b) => b.paid).reduce((acc, b) => acc + b.amount, 0);
  const due = total - paid;
  const overdue = sorted.filter((b) => !b.paid && b.dueDay < today.getDate());

  return `
  <div class="page-head">
    <h1>Bills &amp; regular payments</h1>
    <p>The fixed costs that leave every month whether you look or not. Tick them off as they clear so nothing ambushes the account.</p>
  </div>

  <div class="grid grid-3">
    ${statCard("Monthly bills total", fmtMoney(total), `${sorted.length} regular payments`, "stat-accent")}
    ${statCard("Paid this month", fmtMoney(paid), `${sorted.filter((b) => b.paid).length} of ${sorted.length} bills`, "stat-good")}
    ${statCard("Still to go out", fmtMoney(due), overdue.length ? `${overdue.length} past their due day` : "Nothing overdue")}
  </div>

  ${overdue.length ? `<p class="notice bad mt"><strong>Heads up:</strong> ${overdue.map((b) => escapeHtml(b.name)).join(", ")} ${overdue.length === 1 ? "is" : "are"} past the due day and not marked paid. Check the account before late fees do.</p>` : ""}

  <section class="card mt">
    <h2>This month's bills</h2>
    <p class="sub">Sorted by due day. Marking a bill paid only updates this list — it does not move money.</p>
    <table>
      <thead><tr><th scope="col">Bill</th><th scope="col" class="hide-phone">Category</th><th scope="col">Due</th><th scope="col" class="num">Amount</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
      <tbody>
        ${sorted.map((b) => `<tr>
          <td><strong>${escapeHtml(b.name)}</strong></td>
          <td class="hide-phone"><span class="tag">${escapeHtml(b.category)}</span></td>
          <td>${b.dueDay}${b.dueDay === 1 ? "st" : b.dueDay === 2 ? "nd" : b.dueDay === 3 ? "rd" : "th"}<br><span class="li-sub">${dueLabel(b, today)}</span></td>
          <td class="num">${fmtMoneyCents(b.amount)}</td>
          <td>${b.paid ? `<span class="tag">Paid</span>` : (b.dueDay < today.getDate() ? `<span class="tag tag-bad">Overdue</span>` : `<span class="tag tag-warn">Due</span>`)}</td>
          <td>
            <button type="button" class="small secondary" data-action="toggle-bill" data-id="${b.id}">${b.paid ? "Undo" : "Mark paid"}</button>
            <button type="button" class="small danger" data-action="delete-bill" data-id="${b.id}" aria-label="Remove ${escapeHtml(b.name)}">Remove</button>
          </td>
        </tr>`).join("")}
      </tbody>
    </table>
  </section>

  <section class="card mt">
    <h2>Add a regular bill</h2>
    <p class="sub">Rent, insurance, the phone contract — anything that repeats monthly.</p>
    <form data-form="add-bill">
      <div class="fields">
        <div class="field"><label for="bill-name">Bill name</label><input id="bill-name" name="name" type="text" placeholder="e.g. Council tax" required maxlength="60"></div>
        <div class="field"><label for="bill-amount">Amount ($)</label><input id="bill-amount" name="amount" type="number" min="0.01" step="0.01" placeholder="0.00" required></div>
        <div class="field"><label for="bill-day">Due day of month</label><input id="bill-day" name="dueDay" type="number" min="1" max="31" step="1" placeholder="15" required></div>
        <div class="field"><label for="bill-category">Category</label><select id="bill-category" name="category">${categoryOptions("Utilities", ["needs", "wants"])}</select></div>
      </div>
      <div class="form-actions"><button type="submit">Add bill</button></div>
    </form>
  </section>`;
}

// ---------------------------------------------------------------- Insights
export function renderInsights(state) {
  const today = new Date();
  const key = currentMonthKey(today);
  const split = ruleSplit(state.transactions, key);
  const keys = lastMonths(6, today);
  const avgSpend = averageMonthlySpending(state.transactions, keys);
  const emergency = state.goals.find((g) => /emergency/i.test(g.name));
  const byCat = spendingByCategory(inMonth(state.transactions, key));
  const top = byCat.slice(0, 3);
  const monthSpend = sumType(inMonth(state.transactions, key), "out");

  const pctOf = (v) => (split.income > 0 ? Math.round((v / split.income) * 100) : 0);

  return `
  <div class="page-head">
    <h1>Insights &amp; calculators</h1>
    <p>Plain-language money guidance, worked out with this household's own figures — plus two calculators you can play with.</p>
  </div>

  <section class="card article">
    <p class="kicker">The 50/30/20 rule, with your numbers</p>
    <h2>Half to needs, a third to wants, a fifth to future you</h2>
    <p>The 50/30/20 rule splits take-home pay into three buckets: roughly <strong>50% for needs</strong> (rent, groceries, utilities, transport, health), <strong>30% for wants</strong> (eating out, entertainment, shopping, subscriptions) and <strong>20% for savings and debt payoff</strong>. It is a compass, not a law — high-rent cities bend the first number — but it shows at a glance whether a budget is balanced.</p>
    ${splitBar(split)}
    <div class="legend">
      <span><span class="swatch" style="background:#2d6a4f"></span>Needs ${pctOf(split.needs)}% (target ~50%)</span>
      <span><span class="swatch" style="background:#f59e0b"></span>Wants ${pctOf(split.wants)}% (target ~30%)</span>
      <span><span class="swatch" style="background:#1b4332"></span>Savings ${pctOf(split.savings)}% (target ~20%)</span>
    </div>
    <p class="mt">In ${monthLabel(key)} this household put <strong>${fmtMoney(split.needs)}</strong> into needs, <strong>${fmtMoney(split.wants)}</strong> into wants and kept <strong>${fmtMoney(split.savings)}</strong> of its ${fmtMoney(split.income)} income. ${pctOf(split.needs) > 50 ? "Needs are running hot — the fixed costs (see the Bills page) are the first place to look, since they repeat every month without being re-decided." : "Needs are inside the guideline, which leaves room for the other two buckets to breathe."} ${pctOf(split.savings) >= 20 ? "Savings are at or above the 20% mark — that is the bucket that turns into the emergency fund and the goals on the Goals page." : "Savings are under 20% right now; the usual fix is to move the savings transfer to payday, before spending starts, rather than saving whatever is left at month's end."}</p>
  </section>

  <div class="grid grid-2 mt">
    <section class="card article">
      <p class="kicker">Calculator</p>
      <h2>Emergency fund target</h2>
      <p>An emergency fund covers essential spending if income stops. Three months is a common first target; six suits single-income households. This household spends about <strong>${fmtMoney(avgSpend)} a month</strong> on average.</p>
      <div class="field">
        <label for="ef-months">Months of cover: <output id="ef-months-out" for="ef-months">3</output></label>
        <input id="ef-months" type="range" min="1" max="12" step="1" value="3" data-calc="emergency" data-avg="${Math.round(avgSpend)}">
      </div>
      <p>Target: <strong id="ef-target">${fmtMoney(avgSpend * 3)}</strong>${emergency ? ` · saved so far <strong>${fmtMoney(emergency.saved)}</strong> · still to find <strong id="ef-gap">${fmtMoney(Math.max(0, avgSpend * 3 - emergency.saved))}</strong>` : ""}</p>
      <p>Keep it boring: an instant-access savings account, separate from everyday spending, topped up automatically on payday.</p>
    </section>

    <section class="card article">
      <p class="kicker">Calculator</p>
      <h2>Debt payoff estimator</h2>
      <p>See how long a balance takes to clear and what the interest costs. Small extra payments early make an outsized difference.</p>
      <form data-form="debt-calc">
        <div class="fields">
          <div class="field"><label for="debt-balance">Balance ($)</label><input id="debt-balance" name="balance" type="number" min="0" step="1" value="2400" data-calc="debt"></div>
          <div class="field"><label for="debt-apr">APR (%)</label><input id="debt-apr" name="apr" type="number" min="0" step="0.1" value="19.9" data-calc="debt"></div>
          <div class="field"><label for="debt-payment">Monthly payment ($)</label><input id="debt-payment" name="payment" type="number" min="1" step="1" value="120" data-calc="debt"></div>
        </div>
      </form>
      <p id="debt-result" class="notice good">Enter a balance to see the payoff date and total interest.</p>
      <p>Rule of thumb: if the payment barely covers the monthly interest, the balance hardly moves. Paying the highest-APR debt first (the "avalanche") costs the least interest overall.</p>
    </section>
  </div>

  <section class="card article mt">
    <p class="kicker">This month, in words</p>
    <h2>Where the money went in ${monthLabel(key)}</h2>
    <p>Of the ${fmtMoney(monthSpend)} spent so far, the biggest categories are ${top.map((c) => `<strong>${escapeHtml(c.category)}</strong> (${fmtMoney(c.total)}, ${fmtPercent(c.total, monthSpend)})`).join(", ")}. ${top[0] ? `${escapeHtml(top[0].category)} alone is ${fmtPercent(top[0].total, monthSpend)} of all spending — ${top[0].category === "Housing" ? "normal for a renting household, and the reason the needs bucket runs high." : "worth a look on the Budgets page to see whether it is inside its ceiling."}` : ""}</p>
    <h3 style="margin-top:18px">A 20-minute monthly money routine</h3>
    <ul>
      <li><strong>Payday (5 min):</strong> move the savings amount to the goals before anything else. Pay yourself first, not last.</li>
      <li><strong>Mid-month (5 min):</strong> glance at the Budgets page. Any bar over 85% gets a plan, not a shrug.</li>
      <li><strong>Before big bills (5 min):</strong> check the Bills page for what is due in the next ten days and that the account covers it.</li>
      <li><strong>Month's end (5 min):</strong> read the Overview. Whatever is "left to budget" gets assigned — a goal, a debt, or next month's buffer.</li>
    </ul>
    <h3 style="margin-top:18px">Sinking funds: the quiet superpower</h3>
    <p>Car insurance, birthdays, the boiler — predictable but lumpy costs. A sinking fund is a small monthly amount set aside for a known future bill, so it arrives as a non-event instead of an emergency. The Goals page is built for exactly this: name the cost, divide by the months left, and let the pot fill.</p>
  </section>`;
}
