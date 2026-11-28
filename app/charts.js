// Hand-drawn SVG charts: no library, no network. Each builder returns an
// SVG string sized by its viewBox so it scales from phone to desktop.

import { fmtMoney, shortMonthLabel } from "./money.js";

// Donut of spending share. slices: [{label, value, color}].
export function donutChart(slices, centerTop, centerBottom) {
  const total = slices.reduce((acc, s) => acc + s.value, 0);
  const cx = 110, cy = 110, r = 84, stroke = 34;
  const circumference = 2 * Math.PI * r;
  let offset = 0;
  const arcs = slices.map((s) => {
    const share = total > 0 ? s.value / total : 0;
    const len = share * circumference;
    const arc = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="${stroke}" stroke-dasharray="${len.toFixed(1)} ${(circumference - len).toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"><title>${s.label}: ${fmtMoney(s.value)}</title></circle>`;
    offset += len;
    return arc;
  }).join("");
  const label = slices.map((s) => `${s.label} ${fmtMoney(s.value)}`).join(", ");
  return `<svg class="chart" viewBox="0 0 220 220" role="img" aria-label="Spending by category: ${label}">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#efe9da" stroke-width="${stroke}"></circle>
    ${arcs}
    <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="21" font-weight="750" fill="#123324">${centerTop}</text>
    <text x="${cx}" y="${cy + 17}" text-anchor="middle" font-size="12">${centerBottom}</text>
  </svg>`;
}

// Grouped bars: income (green) vs spending (amber) per month.
// flow: [{key, income, spending}].
export function cashflowChart(flow) {
  const w = 560, h = 240, padL = 8, padB = 28, padT = 14;
  const max = Math.max(...flow.flatMap((f) => [f.income, f.spending]), 1);
  const slot = (w - padL * 2) / flow.length;
  const barW = Math.min(26, slot / 3);
  const plotH = h - padB - padT;
  const bars = flow.map((f, i) => {
    const x0 = padL + i * slot + slot / 2;
    const ih = (f.income / max) * plotH;
    const sh = (f.spending / max) * plotH;
    const base = h - padB;
    return `
      <rect x="${(x0 - barW - 2).toFixed(1)}" y="${(base - ih).toFixed(1)}" width="${barW}" height="${ih.toFixed(1)}" rx="4" fill="#2d6a4f"><title>${shortMonthLabel(f.key)} income ${fmtMoney(f.income)}</title></rect>
      <rect x="${(x0 + 2).toFixed(1)}" y="${(base - sh).toFixed(1)}" width="${barW}" height="${sh.toFixed(1)}" rx="4" fill="#f59e0b"><title>${shortMonthLabel(f.key)} spending ${fmtMoney(f.spending)}</title></rect>
      <text x="${x0.toFixed(1)}" y="${h - 8}" text-anchor="middle" font-size="12">${shortMonthLabel(f.key)}</text>`;
  }).join("");
  const label = flow.map((f) => `${shortMonthLabel(f.key)}: in ${fmtMoney(f.income)}, out ${fmtMoney(f.spending)}`).join("; ");
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Monthly cash flow. ${label}">
    <line x1="${padL}" y1="${h - padB}" x2="${w - padL}" y2="${h - padB}" stroke="#e3ddcf" stroke-width="1.5"></line>
    ${bars}
  </svg>`;
}

// One horizontal stacked bar for the 50/30/20 split.
export function splitBar(split) {
  const total = Math.max(split.income, split.needs + split.wants + split.savings, 1);
  const w = 560, h = 34;
  const parts = [
    { label: "Needs", value: split.needs, color: "#2d6a4f" },
    { label: "Wants", value: split.wants, color: "#f59e0b" },
    { label: "Savings", value: split.savings, color: "#1b4332" },
  ];
  let x = 0;
  const rects = parts.map((p) => {
    const pw = (p.value / total) * w;
    const rect = `<rect x="${x.toFixed(1)}" y="0" width="${Math.max(0, pw).toFixed(1)}" height="${h}" fill="${p.color}"><title>${p.label}: ${fmtMoney(p.value)}</title></rect>`;
    x += pw;
    return rect;
  }).join("");
  const label = parts.map((p) => `${p.label} ${fmtMoney(p.value)}`).join(", ");
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="50/30/20 split of income: ${label}" style="border-radius:9px;overflow:hidden">${rects}</svg>`;
}

// Progress ring for a savings goal, percent in the middle.
export function progressRing(percent, size = 92) {
  const r = (size - 12) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const filled = (Math.min(100, Math.max(0, percent)) / 100) * circumference;
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${Math.round(percent)} percent saved">
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#efe9da" stroke-width="9"></circle>
    <circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#2d6a4f" stroke-width="9" stroke-linecap="round" stroke-dasharray="${filled.toFixed(1)} ${circumference.toFixed(1)}" transform="rotate(-90 ${c} ${c})"></circle>
    <text x="${c}" y="${c + 6}" text-anchor="middle" font-size="18">${Math.round(percent)}%</text>
  </svg>`;
}
