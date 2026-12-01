import { fmtCurrency } from './ui.js';

export function renderBarChart(series, symbol = '$') {
  if (!series || series.length === 0) {
    return `<div class="text-muted" style="padding:36px;text-align:center;">Sin movimientos de ingresos o gastos registrados aún.</div>`;
  }

  const maxVal = Math.max(
    1,
    ...series.flatMap((d) => [Math.abs(d.revenue), Math.abs(d.expenses)])
  );
  const width = 620;
  const height = 220;
  const padLeft = 62;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;
  const groupW = chartW / series.length;
  const barW = Math.min(34, Math.max(14, groupW * 0.28));

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = padTop + chartH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="var(--border)" stroke-dasharray="3,3" />
        <text x="${padLeft - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="10.5" font-family="var(--font-mono)">${symbol}${(val / 1000).toFixed(val >= 1000 ? 0 : 1)}k</text>
      `;
    })
    .join('');

  const bars = series
    .map((d, i) => {
      const cx = padLeft + i * groupW + groupW / 2;
      const revH = (Math.max(0, d.revenue) / maxVal) * chartH;
      const expH = (Math.max(0, d.expenses) / maxVal) * chartH;
      const revY = padTop + chartH - revH;
      const expY = padTop + chartH - expH;
      return `
        <g>
          <rect x="${cx - barW - 3}" y="${revY}" width="${barW}" height="${Math.max(2, revH)}" rx="4" fill="#10b981">
            <title>${d.month} — Ingresos: ${fmtCurrency(d.revenue, symbol)}</title>
          </rect>
          <rect x="${cx + 3}" y="${expY}" width="${barW}" height="${Math.max(2, expH)}" rx="4" fill="#6366f1">
            <title>${d.month} — Costos y Gastos: ${fmtCurrency(d.expenses, symbol)}</title>
          </rect>
          <text x="${cx}" y="${height - 10}" text-anchor="middle" fill="var(--text-secondary)" font-size="11" font-weight="600">${d.month}</text>
        </g>
      `;
    })
    .join('');

  return `
    <div style="width:100%;overflow-x:auto;">
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;display:block;">
        ${gridLines}
        ${bars}
      </svg>
      <div class="flex-row mt-12" style="justify-content:center;font-size:12px;">
        <span class="flex-row" style="gap:6px;"><span class="dot" style="background:#10b981;"></span>Ingresos</span>
        <span class="flex-row" style="gap:6px;"><span class="dot" style="background:#6366f1;"></span>Costos y Gastos</span>
      </div>
    </div>
  `;
}

export function renderDonutChart(items, symbol = '$') {
  const positive = (items || []).filter((i) => i.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 6);
  const total = positive.reduce((s, i) => s + i.amount, 0);
  if (total <= 0) {
    return `<div class="text-muted" style="padding:36px;text-align:center;">Sin gastos operativos registrados.</div>`;
  }

  const palette = ['#10b981', '#3b82f6', '#6366f1', '#f59e0b', '#ec4899', '#64748b'];
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  const segments = positive
    .map((item, idx) => {
      const pct = item.amount / total;
      const dash = pct * circumference;
      const seg = `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="${palette[idx % palette.length]}" stroke-width="22" stroke-dasharray="${dash} ${circumference - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)"><title>${item.name}: ${fmtCurrency(item.amount, symbol)} (${(pct * 100).toFixed(1)}%)</title></circle>`;
      offset += dash;
      return seg;
    })
    .join('');

  const legend = positive
    .map((item, idx) => {
      const pct = ((item.amount / total) * 100).toFixed(1);
      return `
        <div class="flex-between" style="font-size:12px;padding:4px 0;border-bottom:1px dashed var(--border);">
          <span class="flex-row" style="gap:7px;">
            <span class="dot" style="background:${palette[idx % palette.length]};"></span>
            <span style="max-width:165px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${item.name}</span>
          </span>
          <span class="mono fw-700">${pct}%</span>
        </div>
      `;
    })
    .join('');

  return `
    <div style="display:grid;grid-template-columns:180px 1fr;gap:16px;align-items:center;">
      <svg viewBox="0 0 180 180" style="width:170px;height:170px;margin:0 auto;">
        ${segments}
        <text x="90" y="86" text-anchor="middle" fill="var(--text-muted)" font-size="10.5" font-weight="600">TOTAL GASTOS</text>
        <text x="90" y="105" text-anchor="middle" fill="var(--text-primary)" font-size="14" font-weight="800" font-family="var(--font-mono)">${fmtCurrency(total, symbol, 0)}</text>
      </svg>
      <div>${legend}</div>
    </div>
  `;
}
