import { computeRunningLedger, computeSummary, calculateRecordAmounts } from '../engine/accountingEngine.js';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS } from '../data/defaultData.js';
import { store } from '../engine/store.js';
import { icons } from '../components/icons.js';
import { escapeHtml, exportCsv, fmtCurrency, openModal, showToast } from '../components/ui.js';

let filterType = 'all';
let filterMonth = '';
let searchText = '';

export function openRecordModal(defaultType = 'income', existingRecord = null, state = store.getState()) {
  const sym = state.business.currencySymbol || '$';
  const today = new Date().toISOString().slice(0, 10);
  const isEdit = Boolean(existingRecord);
  const currentType = existingRecord ? existingRecord.type : defaultType;

  const buildCategoryOptions = (type, selected = '') => {
    const list = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
    return list.map((c) => `<option value="${escapeHtml(c)}" ${c === selected ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('');
  };

  openModal({
    title: isEdit
      ? `Editar Registro (${existingRecord.id})`
      : currentType === 'income'
        ? 'Registrar Nuevo Ingreso'
        : 'Registrar Nuevo Gasto',
    bodyHtml: `
      <form id="record-form" class="stack-md">
        <div class="form-grid">
          <div class="field">
            <label>Tipo de Movimiento *</label>
            <select name="type" id="rec-type">
              <option value="income" ${currentType === 'income' ? 'selected' : ''}>Ingreso (Dinero que entra)</option>
              <option value="expense" ${currentType === 'expense' ? 'selected' : ''}>Gasto (Dinero que sale)</option>
            </select>
          </div>
          <div class="field">
            <label>Fecha *</label>
            <input type="date" name="date" value="${existingRecord ? existingRecord.date : today}" required />
          </div>
          <div class="field">
            <label>Categoría *</label>
            <select name="category" id="rec-cat">
              ${buildCategoryOptions(currentType, existingRecord?.category || '')}
            </select>
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label id="rec-party-label">${currentType === 'income' ? 'Cliente / Quién paga' : 'Proveedor / Comercio'}</label>
            <input name="party" value="${escapeHtml(existingRecord?.party || '')}" placeholder="Ej. Juan Pérez / Ferretería Central" />
          </div>
          <div class="field">
            <label>Forma de Pago</label>
            <select name="paymentMethod">
              ${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}" ${m === (existingRecord?.paymentMethod || 'Transferencia Bancaria') ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field">
          <label>Descripción / Concepto *</label>
          <input name="description" required value="${escapeHtml(existingRecord?.description || '')}" placeholder="Ej. Pago por servicio de instalación o compra de materiales" />
        </div>

        <div class="form-grid">
          <div class="field">
            <label>Monto Base (${sym}) *</label>
            <input type="number" step="0.01" min="0.01" name="subtotal" id="rec-sub" required value="${existingRecord ? existingRecord.subtotal : ''}" placeholder="0.00" />
          </div>
          <div class="field">
            <label>Impuesto / IVA (%)</label>
            <input type="number" step="0.1" min="0" name="taxRate" id="rec-tax" value="${existingRecord ? existingRecord.taxRate : 0}" />
          </div>
          <div class="field">
            <label>Total Final (${sym})</label>
            <input type="text" id="rec-total-preview" readonly class="mono fw-700" style="background:var(--bg-subtle);" value="${fmtCurrency(existingRecord?.total || 0, sym)}" />
          </div>
        </div>

        <div class="field">
          <label>Notas / Número de factura o recibo (opcional)</label>
          <input name="notes" value="${escapeHtml(existingRecord?.notes || '')}" placeholder="Ej. Recibo #045, transferencia confirmada..." />
        </div>

        <div class="flex-between mt-12">
          <span class="text-muted" style="font-size:12px;">Si no aplicas impuesto, deja el % en 0.</span>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar Cambios' : 'Guardar Registro'}</button>
        </div>
      </form>
    `,
    onMount: (body, close) => {
      const typeSel = body.querySelector('#rec-type');
      const catSel = body.querySelector('#rec-cat');
      const partyLbl = body.querySelector('#rec-party-label');
      const subInp = body.querySelector('#rec-sub');
      const taxInp = body.querySelector('#rec-tax');
      const preview = body.querySelector('#rec-total-preview');

      const refreshPreview = () => {
        const calc = calculateRecordAmounts({
          subtotal: Number(subInp.value) || 0,
          taxRate: Number(taxInp.value) || 0,
        });
        preview.value = fmtCurrency(calc.total, sym);
      };

      typeSel?.addEventListener('change', () => {
        const t = typeSel.value;
        catSel.innerHTML = buildCategoryOptions(t);
        partyLbl.textContent = t === 'income' ? 'Cliente / Quién paga' : 'Proveedor / Comercio';
      });

      subInp?.addEventListener('input', refreshPreview);
      taxInp?.addEventListener('input', refreshPreview);

      body.querySelector('#record-form')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const res = store.saveRecord({
          id: existingRecord?.id,
          type: fd.get('type'),
          date: fd.get('date'),
          category: fd.get('category'),
          party: fd.get('party'),
          paymentMethod: fd.get('paymentMethod'),
          description: fd.get('description'),
          subtotal: Number(fd.get('subtotal')),
          taxRate: Number(fd.get('taxRate')) || 0,
          notes: fd.get('notes'),
        });
        if (!res.ok) {
          showToast(res.error, 'error');
          return;
        }
        showToast(isEdit ? 'Registro actualizado correctamente.' : 'Movimiento guardado en tus registros.');
        close();
      });
    },
  });
}

export function renderRecords(container, state) {
  const sym = state.business.currencySymbol || '$';
  const ledgerRows = computeRunningLedger(state.records);

  const months = Array.from(new Set(state.records.map((r) => (r.date || '').slice(0, 7)).filter(Boolean))).sort().reverse();

  const filtered = ledgerRows
    .filter((r) => {
      if (filterType !== 'all' && r.type !== filterType) return false;
      if (filterMonth && !r.date.startsWith(filterMonth)) return false;
      if (searchText) {
        const q = searchText.toLowerCase();
        return (
          r.id.toLowerCase().includes(q) ||
          r.description.toLowerCase().includes(q) ||
          (r.party || '').toLowerCase().includes(q) ||
          (r.category || '').toLowerCase().includes(q)
        );
      }
      return true;
    })
    .reverse();

  const filteredSummary = computeSummary(filtered);

  container.innerHTML = `
    <div class="stack-md">
      <!-- Top Summary of Filtered Records -->
      <div class="grid-3">
        <div class="kpi-card">
          <div class="kpi-top"><span>INGRESOS (FILTRO ACTUAL)</span></div>
          <div class="kpi-value text-emerald">+${fmtCurrency(filteredSummary.totalIncome, sym)}</div>
          <div class="kpi-foot">${filteredSummary.incomeCount} registros de entrada</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>GASTOS (FILTRO ACTUAL)</span></div>
          <div class="kpi-value text-rose">-${fmtCurrency(filteredSummary.totalExpense, sym)}</div>
          <div class="kpi-foot">${filteredSummary.expenseCount} registros de salida</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>BALANCE RESULTANTE</span></div>
          <div class="kpi-value ${filteredSummary.netBalance >= 0 ? 'text-blue' : 'text-rose'}">${fmtCurrency(filteredSummary.netBalance, sym)}</div>
          <div class="kpi-foot">Diferencia entre ingresos y gastos</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Libro de Registros Contables (${filtered.length})</h3>
            <p class="card-subtitle">Todos tus ingresos y gastos ordenados por fecha con saldo acumulado automático</p>
          </div>
          <div class="flex-row">
            <button class="btn btn-primary" id="btn-add-income">${icons.plus} Nuevo Ingreso</button>
            <button class="btn btn-danger" id="btn-add-expense">${icons.plus} Nuevo Gasto</button>
            <button class="btn btn-sm" id="btn-export-records">${icons.download} Excel / CSV</button>
          </div>
        </div>

        <!-- Filters -->
        <div class="flex-between mb-12">
          <div class="flex-row" style="gap:6px;">
            <button class="btn btn-sm ${filterType === 'all' ? 'btn-primary' : ''}" data-ftype="all">Todos</button>
            <button class="btn btn-sm ${filterType === 'income' ? 'btn-primary' : ''}" data-ftype="income">Solo Ingresos</button>
            <button class="btn btn-sm ${filterType === 'expense' ? 'btn-primary' : ''}" data-ftype="expense">Solo Gastos</button>
          </div>
          <div class="flex-row">
            <select id="rec-month-filter">
              <option value="">Todos los meses</option>
              ${months.map((m) => `<option value="${m}" ${filterMonth === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
            <input type="search" id="rec-search" placeholder="Buscar cliente, concepto o categoría..." value="${escapeHtml(searchText)}" style="min-width:240px;" />
          </div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Fecha / ID</th>
                <th>Tipo</th>
                <th>Concepto y Cliente/Proveedor</th>
                <th>Categoría / Pago</th>
                <th class="num-right">Monto</th>
                <th class="num-right">Saldo Acum.</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="7" class="text-muted" style="text-align:center;padding:30px;">No hay movimientos que coincidan con tu búsqueda.</td></tr>`
                  : filtered
                      .map(
                        (r) => `
                    <tr>
                      <td>
                        <div class="mono fw-700">${escapeHtml(r.date)}</div>
                        <div class="mono text-muted" style="font-size:11px;">${escapeHtml(r.id)}${r.quoteId ? ` · ${escapeHtml(r.quoteId)}` : ''}</div>
                      </td>
                      <td>
                        <span class="badge ${r.type === 'income' ? 'badge-emerald' : 'badge-rose'}">
                          ${r.type === 'income' ? 'Ingreso' : 'Gasto'}
                        </span>
                      </td>
                      <td>
                        <strong>${escapeHtml(r.description)}</strong>
                        <div class="text-muted" style="font-size:11.5px;">
                          ${escapeHtml(r.party || '—')}${r.notes ? ` · ${escapeHtml(r.notes)}` : ''}
                        </div>
                      </td>
                      <td>
                        <div>${escapeHtml(r.category)}</div>
                        <div class="text-muted" style="font-size:11.5px;">${escapeHtml(r.paymentMethod)}</div>
                      </td>
                      <td class="num-right fw-700 ${r.type === 'income' ? 'text-emerald' : 'text-rose'}">
                        ${r.type === 'income' ? '+' : '-'}${fmtCurrency(r.total, sym)}
                        ${r.taxAmount > 0 ? `<div class="text-muted" style="font-size:10.5px;font-weight:400;">incl. imp. ${fmtCurrency(r.taxAmount, sym)}</div>` : ''}
                      </td>
                      <td class="num-right fw-700">${fmtCurrency(r.runningBalance, sym)}</td>
                      <td>
                        <div class="flex-row" style="gap:5px;">
                          <button class="btn btn-sm" data-edit-rec="${r.id}">Editar</button>
                          <button class="btn btn-sm btn-danger" data-del-rec="${r.id}">×</button>
                        </div>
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
    </div>
  `;

  container.querySelector('#btn-add-income')?.addEventListener('click', () => openRecordModal('income', null, state));
  container.querySelector('#btn-add-expense')?.addEventListener('click', () => openRecordModal('expense', null, state));

  container.querySelectorAll('[data-ftype]').forEach((btn) => {
    btn.addEventListener('click', () => {
      filterType = btn.dataset.ftype;
      renderRecords(container, store.getState());
    });
  });

  container.querySelector('#rec-month-filter')?.addEventListener('change', (e) => {
    filterMonth = e.target.value;
    renderRecords(container, store.getState());
  });

  container.querySelector('#rec-search')?.addEventListener('input', (e) => {
    searchText = e.target.value;
    renderRecords(container, store.getState());
  });

  container.querySelectorAll('[data-edit-rec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = state.records.find((r) => r.id === btn.dataset.editRec);
      if (rec) openRecordModal(rec.type, rec, state);
    });
  });

  container.querySelectorAll('[data-del-rec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('¿Eliminar este registro contable?')) {
        store.deleteRecord(btn.dataset.delRec);
        showToast('Registro eliminado.', 'info');
      }
    });
  });

  container.querySelector('#btn-export-records')?.addEventListener('click', () => {
    exportCsv(
      'registros_contables.csv',
      ['ID', 'Fecha', 'Tipo', 'Categoría', 'Cliente/Proveedor', 'Descripción', 'Forma Pago', 'Subtotal', 'Impuesto', 'Total', 'Saldo Acumulado', 'Notas'],
      filtered.map((r) => [
        r.id,
        r.date,
        r.type === 'income' ? 'Ingreso' : 'Gasto',
        r.category,
        r.party,
        r.description,
        r.paymentMethod,
        r.subtotal,
        r.taxAmount,
        r.type === 'income' ? r.total : -r.total,
        r.runningBalance,
        r.notes,
      ])
    );
    showToast('Registros exportados en formato Excel (CSV).');
  });
}
