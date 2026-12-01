import {
  calculateQuoteTotals,
  computeCategoryBreakdown,
  computeMonthlySeries,
  computeQuotesOverview,
  computeSummary,
} from '../engine/accountingEngine.js';
import { QUOTE_STATUSES } from '../data/defaultData.js';
import { renderBarChart, renderDonutChart } from '../components/charts.js';
import { icons } from '../components/icons.js';
import { escapeHtml, fmtCurrency, fmtPercent } from '../components/ui.js';
import { openRecordModal } from './records.js';
import { openQuoteModal, openQuotePreviewModal } from './quotes.js';

export function renderDashboard(container, state, navigate) {
  const sym = state.business.currencySymbol || '$';
  const summary = computeSummary(state.records);
  const quotesInfo = computeQuotesOverview(state.quotes);
  const series = computeMonthlySeries(state.records);
  const expenseCats = computeCategoryBreakdown(state.records, 'expense');

  const recentRecords = [...state.records]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
    .slice(0, 6);
  const recentQuotes = state.quotes.slice(0, 4);

  container.innerHTML = `
    <div class="stack-md">
      <!-- Quick Hero Actions -->
      <div class="card" style="background:linear-gradient(135deg, var(--bg-surface) 0%, var(--accent-soft) 100%);border-color:var(--accent-border);">
        <div class="flex-between">
          <div>
            <h3 class="card-title" style="font-size:17px;">Bienvenido a ${escapeHtml(state.business.name)}</h3>
            <p class="card-subtitle" style="font-size:13px;">Controla tus ingresos, gastos y cotizaciones desde un solo lugar, sin complicaciones.</p>
          </div>
          <div class="flex-row">
            <button class="btn btn-primary" id="dash-add-income">${icons.plus} Registrar Ingreso</button>
            <button class="btn btn-danger" id="dash-add-expense">${icons.plus} Registrar Gasto</button>
            <button class="btn" id="dash-new-quote">${icons.invoices} Nueva Cotización</button>
          </div>
        </div>
      </div>

      <!-- 4 Simple KPIs -->
      <div class="grid-4">
        <div class="kpi-card">
          <div class="kpi-top">
            <span>TOTAL INGRESOS</span>
            <div class="kpi-icon emerald">${icons.analytics}</div>
          </div>
          <div class="kpi-value text-emerald">${fmtCurrency(summary.totalIncome, sym)}</div>
          <div class="kpi-foot">${summary.incomeCount} entradas registradas</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span>TOTAL GASTOS</span>
            <div class="kpi-icon rose">${icons.wallet}</div>
          </div>
          <div class="kpi-value text-rose">${fmtCurrency(summary.totalExpense, sym)}</div>
          <div class="kpi-foot">${summary.expenseCount} salidas registradas</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span>GANANCIA / SALDO NETO</span>
            <div class="kpi-icon ${summary.netBalance >= 0 ? 'blue' : 'rose'}">${icons.statements}</div>
          </div>
          <div class="kpi-value ${summary.netBalance >= 0 ? 'text-blue' : 'text-rose'}">${fmtCurrency(summary.netBalance, sym)}</div>
          <div class="kpi-foot">
            <span class="badge ${summary.netBalance >= 0 ? 'badge-emerald' : 'badge-rose'}">Margen ${fmtPercent(summary.profitMargin)}</span>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-top">
            <span>COTIZACIONES ACTIVAS</span>
            <div class="kpi-icon amber">${icons.invoices}</div>
          </div>
          <div class="kpi-value">${fmtCurrency(quotesInfo.pendingAmount, sym)}</div>
          <div class="kpi-foot">${quotesInfo.draftCount + quotesInfo.sentCount} por aprobar · ${quotesInfo.approvedCount} aprobadas</div>
        </div>
      </div>

      <!-- Charts -->
      <div class="grid-2-1">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Ingresos vs. Gastos por Mes</h3>
              <p class="card-subtitle">Comparación directa de lo que entra y sale cada mes</p>
            </div>
            <button class="btn btn-sm" data-nav="reports">Ver Reporte Completo</button>
          </div>
          ${renderBarChart(series, sym)}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">¿En qué se va el dinero?</h3>
              <p class="card-subtitle">Gastos agrupados por categoría</p>
            </div>
          </div>
          ${renderDonutChart(expenseCats, sym)}
        </div>
      </div>

      <!-- Recent Records & Quotes -->
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Últimos Registros Contables</h3>
              <p class="card-subtitle">Movimientos más recientes</p>
            </div>
            <button class="btn btn-sm" data-nav="records">Ver Todos</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th class="num-right">Monto</th>
                </tr>
              </thead>
              <tbody>
                ${
                  recentRecords.length === 0
                    ? `<tr><td colspan="3" class="text-muted" style="text-align:center;padding:24px;">Aún no tienes movimientos registrados.</td></tr>`
                    : recentRecords
                        .map(
                          (r) => `
                      <tr>
                        <td class="mono">${escapeHtml(r.date)}</td>
                        <td>
                          <strong>${escapeHtml(r.description || r.category)}</strong>
                          <div class="text-muted" style="font-size:11.5px;">${escapeHtml(r.party || r.category)}</div>
                        </td>
                        <td class="num-right fw-700 ${r.type === 'income' ? 'text-emerald' : 'text-rose'}">
                          ${r.type === 'income' ? '+' : '-'}${fmtCurrency(r.total, sym)}
                        </td>
                      </tr>
                    `
                        )
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Cotizaciones Recientes</h3>
              <p class="card-subtitle">Haz clic en "Ver / PDF" para imprimir o enviar</p>
            </div>
            <button class="btn btn-sm" data-nav="quotes">Ver Todas</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Número / Cliente</th>
                  <th>Estado</th>
                  <th class="num-right">Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${
                  recentQuotes.length === 0
                    ? `<tr><td colspan="4" class="text-muted" style="text-align:center;padding:24px;">Aún no has creado cotizaciones.</td></tr>`
                    : recentQuotes
                        .map((q) => {
                          const calc = calculateQuoteTotals(q);
                          const st = QUOTE_STATUSES[q.status] || QUOTE_STATUSES.draft;
                          return `
                            <tr>
                              <td>
                                <span class="mono fw-700">${escapeHtml(q.id)}</span> · <strong>${escapeHtml(q.clientName)}</strong>
                                <div class="text-muted" style="font-size:11.5px;">${escapeHtml(q.title)}</div>
                              </td>
                              <td><span class="badge ${st.badge}">${st.label}</span></td>
                              <td class="num-right fw-700">${fmtCurrency(calc.total, sym)}</td>
                              <td><button class="btn btn-sm" data-preview-quote="${q.id}">Ver / PDF</button></td>
                            </tr>
                          `;
                        })
                        .join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#dash-add-income')?.addEventListener('click', () => openRecordModal('income', null, state));
  container.querySelector('#dash-add-expense')?.addEventListener('click', () => openRecordModal('expense', null, state));
  container.querySelector('#dash-new-quote')?.addEventListener('click', () => openQuoteModal(null, state));

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  container.querySelectorAll('[data-preview-quote]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = state.quotes.find((x) => x.id === btn.dataset.previewQuote);
      if (q) openQuotePreviewModal(q, state);
    });
  });
}
