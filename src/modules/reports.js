import { computeCategoryBreakdown, computeSummary } from '../engine/accountingEngine.js';
import { store } from '../engine/store.js';
import { icons } from '../components/icons.js';
import { downloadTextFile, escapeHtml, fmtCurrency, fmtPercent, showToast } from '../components/ui.js';

let startDate = '';
let endDate = '';

export function renderReports(container, state) {
  const sym = state.business.currencySymbol || '$';
  const summary = computeSummary(state.records, {
    startDate: startDate || null,
    endDate: endDate || null,
  });
  const incomeCats = computeCategoryBreakdown(summary.records, 'income');
  const expenseCats = computeCategoryBreakdown(summary.records, 'expense');
  const today = new Date().toISOString().slice(0, 10);

  const renderBreakdownTable = (title, items, total, colorClass) => `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>${title}</th>
            <th class="num-right">Monto</th>
            <th class="num-right">%</th>
          </tr>
        </thead>
        <tbody>
          ${
            items.length === 0
              ? `<tr><td colspan="3" class="text-muted">Sin movimientos en este rango.</td></tr>`
              : items
                  .map(
                    (i) => `
                <tr>
                  <td>${escapeHtml(i.name)}</td>
                  <td class="num-right fw-700">${fmtCurrency(i.amount, sym)}</td>
                  <td class="num-right text-muted">${total > 0 ? ((i.amount / total) * 100).toFixed(1) : '0.0'}%</td>
                </tr>
              `
                  )
                  .join('')
          }
          <tr class="total-row">
            <td>TOTAL</td>
            <td class="num-right ${colorClass}">${fmtCurrency(total, sym)}</td>
            <td class="num-right">100%</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;

  container.innerHTML = `
    <div class="stack-md">
      <!-- Report Card -->
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Reporte de Ingresos y Gastos</h3>
            <p class="card-subtitle">${escapeHtml(state.business.name)} · Resumen listo para imprimir o compartir</p>
          </div>
          <div class="flex-row no-print">
            <input type="date" id="rep-start" value="${startDate}" title="Desde" />
            <span class="text-muted">a</span>
            <input type="date" id="rep-end" value="${endDate}" title="Hasta" />
            <button class="btn btn-primary btn-sm" onclick="window.print()">${icons.print} Imprimir / PDF</button>
          </div>
        </div>

        <div class="grid-4 mb-12">
          <div class="kpi-card">
            <div class="kpi-top"><span>INGRESOS DEL PERIODO</span></div>
            <div class="kpi-value text-emerald">${fmtCurrency(summary.totalIncome, sym)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span>GASTOS DEL PERIODO</span></div>
            <div class="kpi-value text-rose">${fmtCurrency(summary.totalExpense, sym)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span>GANANCIA NETA</span></div>
            <div class="kpi-value ${summary.netBalance >= 0 ? 'text-blue' : 'text-rose'}">${fmtCurrency(summary.netBalance, sym)}</div>
            <div class="kpi-foot">Margen ${fmtPercent(summary.profitMargin)}</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-top"><span>IMPUESTOS (COBRADO - PAGADO)</span></div>
            <div class="kpi-value">${fmtCurrency(summary.netTaxDiff, sym)}</div>
            <div class="kpi-foot">Cobrado ${fmtCurrency(summary.totalIncomeTax, sym)} · Pagado ${fmtCurrency(summary.totalExpenseTax, sym)}</div>
          </div>
        </div>

        <div class="grid-2">
          ${renderBreakdownTable('Ingresos por Categoría', incomeCats, summary.totalIncome, 'text-emerald')}
          ${renderBreakdownTable('Gastos por Categoría', expenseCats, summary.totalExpense, 'text-rose')}
        </div>
      </div>

      <!-- Backup & Reset -->
      <div class="card no-print">
        <div class="card-header">
          <div>
            <h3 class="card-title">Respaldo y Limpieza de Datos</h3>
            <p class="card-subtitle">Tus datos se guardan automáticamente en este navegador. Descarga una copia cuando quieras.</p>
          </div>
        </div>
        <div class="flex-row">
          <button class="btn btn-primary" id="btn-backup-json">${icons.download} Guardar Respaldo (.JSON)</button>
          <label class="btn" style="cursor:pointer;">
            Restaurar desde Respaldo .JSON
            <input type="file" id="input-restore-json" accept="application/json" style="display:none;" />
          </label>
          <button class="btn" id="btn-start-blank">Empezar en Blanco (Borrar Ejemplos)</button>
          <button class="btn btn-danger" id="btn-reset-demo">Cargar Datos de Ejemplo</button>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#rep-start')?.addEventListener('change', (e) => {
    startDate = e.target.value;
    renderReports(container, state);
  });

  container.querySelector('#rep-end')?.addEventListener('change', (e) => {
    endDate = e.target.value;
    renderReports(container, state);
  });

  container.querySelector('#btn-backup-json')?.addEventListener('click', () => {
    downloadTextFile(`respaldo_contable_${today}.json`, store.exportJSON());
    showToast('Respaldo descargado correctamente.');
  });

  container.querySelector('#input-restore-json')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      store.importJSON(txt);
      showToast('Respaldo restaurado exitosamente.');
    } catch (err) {
      showToast(err.message || 'No se pudo leer el archivo.', 'error');
    }
  });

  container.querySelector('#btn-start-blank')?.addEventListener('click', () => {
    if (confirm('¿Borrar los ejemplos y dejar tus registros y cotizaciones en cero para empezar con tu negocio?')) {
      store.startBlank();
      showToast('¡Listo! Todo en blanco para empezar con tus datos reales.');
    }
  });

  container.querySelector('#btn-reset-demo')?.addEventListener('click', () => {
    if (confirm('¿Restaurar los registros y cotizaciones de ejemplo?')) {
      store.resetDemo();
      showToast('Datos de ejemplo restaurados.');
    }
  });
}
