import { calculateQuoteTotals, computeQuotesOverview } from '../engine/accountingEngine.js';
import { PAYMENT_METHODS, QUOTE_STATUSES } from '../data/defaultData.js';
import { store } from '../engine/store.js';
import { icons } from '../components/icons.js';
import { escapeHtml, fmtCurrency, openModal, showToast } from '../components/ui.js';

let quoteFilter = 'all';
let quoteSearch = '';

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function openQuoteModal(existingQuote = null, state = store.getState()) {
  const sym = state.business.currencySymbol || '$';
  const today = new Date().toISOString().slice(0, 10);
  const isEdit = Boolean(existingQuote);

  let items = existingQuote
    ? existingQuote.items.map((i) => ({ ...i }))
    : [{ description: '', qty: 1, unitPrice: 0 }];

  openModal({
    title: isEdit ? `Editar Cotización ${existingQuote.id}` : 'Crear Nueva Cotización',
    bodyHtml: `
      <form id="quote-form" class="stack-md">
        <div class="form-grid">
          <div class="field">
            <label>Cliente / Empresa *</label>
            <input name="clientName" required value="${escapeHtml(existingQuote?.clientName || '')}" placeholder="Ej. Constructora Solís S.A." />
          </div>
          <div class="field">
            <label>Teléfono / Correo del Cliente</label>
            <input name="clientContact" value="${escapeHtml(existingQuote?.clientContact || '')}" placeholder="Ej. correo@cliente.com · 809-555-0000" />
          </div>
        </div>

        <div class="form-grid">
          <div class="field" style="grid-column: span 2;">
            <label>Título o Asunto de la Cotización *</label>
            <input name="title" required value="${escapeHtml(existingQuote?.title || '')}" placeholder="Ej. Remodelación de oficina / Paquete de diseño web" />
          </div>
          <div class="field">
            <label>Estado</label>
            <select name="status">
              <option value="draft" ${(existingQuote?.status || 'draft') === 'draft' ? 'selected' : ''}>Borrador</option>
              <option value="sent" ${existingQuote?.status === 'sent' ? 'selected' : ''}>Enviada al cliente</option>
              <option value="approved" ${existingQuote?.status === 'approved' ? 'selected' : ''}>Aprobada</option>
              <option value="rejected" ${existingQuote?.status === 'rejected' ? 'selected' : ''}>Rechazada</option>
            </select>
          </div>
        </div>

        <div class="form-grid">
          <div class="field">
            <label>Dirección del Cliente (opcional)</label>
            <input name="clientAddress" value="${escapeHtml(existingQuote?.clientAddress || '')}" placeholder="Ciudad, calle o local" />
          </div>
          <div class="field">
            <label>Fecha Emisión *</label>
            <input type="date" name="date" value="${existingQuote?.date || today}" required />
          </div>
          <div class="field">
            <label>Válida Hasta *</label>
            <input type="date" name="validUntil" value="${existingQuote?.validUntil || addDays(today, 15)}" required />
          </div>
        </div>

        <!-- Line Items -->
        <div>
          <div class="flex-between mb-12">
            <label class="fw-700" style="font-size:13px;">Productos o Servicios Cotizados</label>
            <button type="button" class="btn btn-sm" id="q-add-item">${icons.plus} Agregar Concepto</button>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style="width:46%;">Descripción</th>
                  <th class="num-right" style="width:15%;">Cant.</th>
                  <th class="num-right" style="width:20%;">Precio Unit. (${sym})</th>
                  <th class="num-right" style="width:14%;">Subtotal</th>
                  <th style="width:5%;"></th>
                </tr>
              </thead>
              <tbody id="q-items-body"></tbody>
            </table>
          </div>
        </div>

        <!-- Totals & Tax -->
        <div class="form-grid">
          <div class="field">
            <label>Descuento (${sym})</label>
            <input type="number" step="0.01" min="0" name="discount" id="q-discount" value="${existingQuote?.discount || 0}" />
          </div>
          <div class="field">
            <label>Impuesto / IVA (%)</label>
            <input type="number" step="0.1" min="0" name="taxRate" id="q-tax" value="${existingQuote ? existingQuote.taxRate : state.business.defaultTaxRate}" />
          </div>
          <div class="callout emerald" style="align-items:center;justify-content:space-between;">
            <span class="fw-700">TOTAL:</span>
            <span class="mono fw-700" style="font-size:18px;" id="q-grand-total">${fmtCurrency(0, sym)}</span>
          </div>
        </div>

        <div class="field">
          <label>Notas y Condiciones Comerciales</label>
          <textarea name="notes" rows="2" placeholder="Forma de pago, tiempos de entrega, garantía...">${escapeHtml(existingQuote?.notes ?? state.business.defaultQuoteTerms)}</textarea>
        </div>

        <div class="flex-between mt-12">
          <span class="text-muted" style="font-size:12px;">Podrás ver la vista previa e imprimir/guardar en PDF al instante.</span>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Guardar Cambios' : 'Guardar Cotización'}</button>
        </div>
      </form>
    `,
    onMount: (body, close) => {
      const tbody = body.querySelector('#q-items-body');
      const discountInp = body.querySelector('#q-discount');
      const taxInp = body.querySelector('#q-tax');
      const grandTotalEl = body.querySelector('#q-grand-total');

      const updateTotals = () => {
        const calc = calculateQuoteTotals({
          items,
          discount: Number(discountInp.value) || 0,
          taxRate: Number(taxInp.value) || 0,
        });
        grandTotalEl.textContent = fmtCurrency(calc.total, sym);
        const lineCells = tbody.querySelectorAll('.q-line-total');
        calc.items.forEach((ci, idx) => {
          if (lineCells[idx]) lineCells[idx].textContent = fmtCurrency(ci.lineTotal, sym);
        });
      };

      const renderItems = () => {
        tbody.innerHTML = items
          .map(
            (item, idx) => `
          <tr data-idx="${idx}">
            <td><input type="text" class="q-desc" value="${escapeHtml(item.description)}" placeholder="Ej. Instalación, diseño, producto..." style="width:100%;" required /></td>
            <td><input type="number" step="0.01" min="0.01" class="q-qty num-right" value="${item.qty}" style="width:100%;" required /></td>
            <td><input type="number" step="0.01" min="0" class="q-price num-right" value="${item.unitPrice}" style="width:100%;" required /></td>
            <td class="num-right fw-700 q-line-total">${fmtCurrency((item.qty || 0) * (item.unitPrice || 0), sym)}</td>
            <td><button type="button" class="btn btn-sm btn-danger q-remove" ${items.length <= 1 ? 'disabled' : ''}>×</button></td>
          </tr>
        `
          )
          .join('');

        tbody.querySelectorAll('tr').forEach((tr) => {
          const idx = Number(tr.dataset.idx);
          tr.querySelector('.q-desc')?.addEventListener('input', (e) => {
            items[idx].description = e.target.value;
          });
          tr.querySelector('.q-qty')?.addEventListener('input', (e) => {
            items[idx].qty = Number(e.target.value) || 0;
            updateTotals();
          });
          tr.querySelector('.q-price')?.addEventListener('input', (e) => {
            items[idx].unitPrice = Number(e.target.value) || 0;
            updateTotals();
          });
          tr.querySelector('.q-remove')?.addEventListener('click', () => {
            if (items.length > 1) {
              items.splice(idx, 1);
              renderItems();
            }
          });
        });

        updateTotals();
      };

      renderItems();

      body.querySelector('#q-add-item')?.addEventListener('click', () => {
        items.push({ description: '', qty: 1, unitPrice: 0 });
        renderItems();
      });

      discountInp?.addEventListener('input', updateTotals);
      taxInp?.addEventListener('input', updateTotals);

      body.querySelector('#quote-form')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        const res = store.saveQuote({
          id: existingQuote?.id,
          clientName: fd.get('clientName'),
          clientContact: fd.get('clientContact'),
          clientAddress: fd.get('clientAddress'),
          title: fd.get('title'),
          status: fd.get('status'),
          date: fd.get('date'),
          validUntil: fd.get('validUntil'),
          discount: Number(fd.get('discount')) || 0,
          taxRate: Number(fd.get('taxRate')) || 0,
          notes: fd.get('notes'),
          items,
        });
        if (!res.ok) {
          showToast(res.error, 'error');
          return;
        }
        showToast(isEdit ? `Cotización ${res.quote.id} actualizada.` : `Cotización ${res.quote.id} creada correctamente.`);
        close();
      });
    },
  });
}

export function openQuotePreviewModal(quote, state = store.getState()) {
  const sym = state.business.currencySymbol || '$';
  const calc = calculateQuoteTotals(quote);
  const b = state.business;
  const st = QUOTE_STATUSES[quote.status] || QUOTE_STATUSES.draft;

  openModal({
    title: `Vista Previa — ${quote.id}`,
    bodyHtml: `
      <div class="quote-sheet" id="printable-quote">
        <div class="flex-between" style="border-bottom:2px solid var(--border-strong);padding-bottom:14px;margin-bottom:16px;">
          <div>
            <div style="font-size:20px;font-weight:800;letter-spacing:-0.02em;">${escapeHtml(b.name)}</div>
            <div class="text-muted" style="font-size:12px;">${escapeHtml(b.taxId)}</div>
            <div class="text-muted" style="font-size:12px;">${escapeHtml(b.address)}</div>
            <div class="text-muted" style="font-size:12px;">${escapeHtml(b.phone)} · ${escapeHtml(b.email)}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;color:var(--accent);">COTIZACIÓN</div>
            <div class="mono fw-700" style="font-size:20px;">${escapeHtml(quote.id)}</div>
            <div style="font-size:12px;">Fecha: <span class="mono">${escapeHtml(quote.date)}</span></div>
            <div style="font-size:12px;">Válida hasta: <span class="mono">${escapeHtml(quote.validUntil)}</span></div>
            <div class="no-print" style="margin-top:6px;"><span class="badge ${st.badge}">${st.label}</span></div>
          </div>
        </div>

        <div style="background:var(--bg-subtle);border:1px solid var(--border);border-radius:10px;padding:12px 14px;margin-bottom:16px;">
          <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Preparado para</div>
          <div style="font-size:15px;font-weight:700;">${escapeHtml(quote.clientName)}</div>
          ${quote.clientContact ? `<div style="font-size:12.5px;color:var(--text-secondary);">${escapeHtml(quote.clientContact)}</div>` : ''}
          ${quote.clientAddress ? `<div style="font-size:12.5px;color:var(--text-secondary);">${escapeHtml(quote.clientAddress)}</div>` : ''}
          <div style="margin-top:6px;font-size:13px;"><strong>Asunto:</strong> ${escapeHtml(quote.title)}</div>
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Descripción</th>
                <th class="num-right">Cantidad</th>
                <th class="num-right">Precio Unit.</th>
                <th class="num-right">Importe</th>
              </tr>
            </thead>
            <tbody>
              ${calc.items
                .map(
                  (item) => `
                <tr>
                  <td>${escapeHtml(item.description)}</td>
                  <td class="num-right">${item.qty}</td>
                  <td class="num-right">${fmtCurrency(item.unitPrice, sym)}</td>
                  <td class="num-right fw-700">${fmtCurrency(item.lineTotal, sym)}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div style="display:flex;justify-content:flex-end;margin-top:14px;">
          <table style="width:290px;">
            <tbody>
              <tr><td>Subtotal</td><td class="num-right">${fmtCurrency(calc.subtotal, sym)}</td></tr>
              ${calc.discount > 0 ? `<tr><td>Descuento</td><td class="num-right text-rose">-${fmtCurrency(calc.discount, sym)}</td></tr>` : ''}
              ${calc.taxRate > 0 ? `<tr><td>Impuesto (${calc.taxRate}%)</td><td class="num-right">${fmtCurrency(calc.taxAmount, sym)}</td></tr>` : ''}
              <tr class="total-row">
                <td style="font-size:15px;">TOTAL</td>
                <td class="num-right text-emerald" style="font-size:16px;">${fmtCurrency(calc.total, sym)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        ${
          quote.notes
            ? `<div style="margin-top:16px;padding-top:12px;border-top:1px dashed var(--border);font-size:12.5px;color:var(--text-secondary);">
                <strong>Notas y condiciones:</strong><br/>${escapeHtml(quote.notes)}
              </div>`
            : ''
        }

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:34px;padding-top:10px;font-size:12px;color:var(--text-muted);text-align:center;">
          <div style="border-top:1px solid var(--border-strong);padding-top:6px;">Elaborado por · ${escapeHtml(b.name)}</div>
          <div style="border-top:1px solid var(--border-strong);padding-top:6px;">Aceptación y Firma · ${escapeHtml(quote.clientName)}</div>
        </div>
      </div>

      <div class="flex-between mt-16 no-print">
        <button class="btn" id="btn-copy-quote-text">Copiar resumen para WhatsApp</button>
        <button class="btn btn-primary" onclick="window.print()">${icons.print} Imprimir / Guardar PDF</button>
      </div>
    `,
    onMount: (body) => {
      body.querySelector('#btn-copy-quote-text')?.addEventListener('click', async () => {
        const lines = [
          `*COTIZACIÓN ${quote.id}* — ${b.name}`,
          `Cliente: ${quote.clientName}`,
          `Asunto: ${quote.title}`,
          `Válida hasta: ${quote.validUntil}`,
          '',
          ...calc.items.map((i) => `• ${i.description} (x${i.qty}): ${fmtCurrency(i.lineTotal, sym)}`),
          '',
          `Subtotal: ${fmtCurrency(calc.subtotal, sym)}`,
          ...(calc.discount > 0 ? [`Descuento: -${fmtCurrency(calc.discount, sym)}`] : []),
          ...(calc.taxRate > 0 ? [`Impuesto (${calc.taxRate}%): ${fmtCurrency(calc.taxAmount, sym)}`] : []),
          `*TOTAL: ${fmtCurrency(calc.total, sym)}*`,
          ...(quote.notes ? ['', `Notas: ${quote.notes}`] : []),
        ].join('\n');

        try {
          await navigator.clipboard.writeText(lines);
          showToast('Resumen copiado. ¡Listo para pegar en WhatsApp o correo!');
        } catch {
          showToast('No se pudo copiar automáticamente al portapapeles.', 'error');
        }
      });
    },
  });
}

export function renderQuotes(container, state) {
  const sym = state.business.currencySymbol || '$';
  const overview = computeQuotesOverview(state.quotes);

  const filtered = state.quotes.filter((q) => {
    if (quoteFilter !== 'all' && q.status !== quoteFilter) return false;
    if (quoteSearch) {
      const s = quoteSearch.toLowerCase();
      return (
        q.id.toLowerCase().includes(s) ||
        q.clientName.toLowerCase().includes(s) ||
        (q.title || '').toLowerCase().includes(s)
      );
    }
    return true;
  });

  container.innerHTML = `
    <div class="stack-md">
      <div class="grid-4">
        <div class="kpi-card">
          <div class="kpi-top"><span>TOTAL COTIZACIONES</span></div>
          <div class="kpi-value">${overview.totalCount}</div>
          <div class="kpi-foot">${overview.draftCount} borradores · ${overview.sentCount} enviadas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>EN NEGOCIACIÓN</span></div>
          <div class="kpi-value text-blue">${fmtCurrency(overview.pendingAmount, sym)}</div>
          <div class="kpi-foot">Pendientes de aprobación</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>APROBADAS</span></div>
          <div class="kpi-value text-emerald">${fmtCurrency(overview.approvedAmount, sym)}</div>
          <div class="kpi-foot">${overview.approvedCount} cotizaciones cerradas</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-top"><span>RECHAZADAS</span></div>
          <div class="kpi-value text-muted">${overview.rejectedCount}</div>
          <div class="kpi-foot">Historial archivado</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Gestión de Cotizaciones para Clientes</h3>
            <p class="card-subtitle">Crea presupuestos profesionales, imprímelos en PDF o conviértelos a ingreso cuando el cliente apruebe</p>
          </div>
          <button class="btn btn-primary" id="btn-new-quote">${icons.plus} Nueva Cotización</button>
        </div>

        <div class="flex-between mb-12">
          <div class="flex-row" style="gap:6px;">
            <button class="btn btn-sm ${quoteFilter === 'all' ? 'btn-primary' : ''}" data-qfilter="all">Todas</button>
            <button class="btn btn-sm ${quoteFilter === 'draft' ? 'btn-primary' : ''}" data-qfilter="draft">Borrador</button>
            <button class="btn btn-sm ${quoteFilter === 'sent' ? 'btn-primary' : ''}" data-qfilter="sent">Enviadas</button>
            <button class="btn btn-sm ${quoteFilter === 'approved' ? 'btn-primary' : ''}" data-qfilter="approved">Aprobadas</button>
            <button class="btn btn-sm ${quoteFilter === 'rejected' ? 'btn-primary' : ''}" data-qfilter="rejected">Rechazadas</button>
          </div>
          <input type="search" id="quote-search" placeholder="Buscar por número o cliente..." value="${escapeHtml(quoteSearch)}" style="min-width:240px;" />
        </div>

        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cotización</th>
                <th>Cliente y Asunto</th>
                <th>Emisión / Vence</th>
                <th>Estado</th>
                <th class="num-right">Total</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              ${
                filtered.length === 0
                  ? `<tr><td colspan="6" class="text-muted" style="text-align:center;padding:30px;">No hay cotizaciones en esta vista. ¡Crea la primera con "Nueva Cotización"!</td></tr>`
                  : filtered
                      .map((q) => {
                        const calc = calculateQuoteTotals(q);
                        return `
                          <tr>
                            <td class="mono fw-700">${escapeHtml(q.id)}</td>
                            <td>
                              <strong>${escapeHtml(q.clientName)}</strong>
                              <div class="text-muted" style="font-size:11.5px;">${escapeHtml(q.title)} (${q.items.length} conceptos)</div>
                            </td>
                            <td class="mono" style="font-size:12px;">
                              ${escapeHtml(q.date)}<br/>
                              <span class="text-muted">Vence: ${escapeHtml(q.validUntil)}</span>
                            </td>
                            <td>
                              <select class="q-status-sel" data-qstatus="${q.id}" style="padding:4px 8px;font-size:12px;">
                                <option value="draft" ${q.status === 'draft' ? 'selected' : ''}>Borrador</option>
                                <option value="sent" ${q.status === 'sent' ? 'selected' : ''}>Enviada</option>
                                <option value="approved" ${q.status === 'approved' ? 'selected' : ''}>Aprobada</option>
                                <option value="rejected" ${q.status === 'rejected' ? 'selected' : ''}>Rechazada</option>
                              </select>
                            </td>
                            <td class="num-right fw-700">${fmtCurrency(calc.total, sym)}</td>
                            <td>
                              <div class="flex-row" style="gap:5px;">
                                <button class="btn btn-sm" data-qview="${q.id}">Ver / PDF</button>
                                <button class="btn btn-sm" data-qedit="${q.id}">Editar</button>
                                ${
                                  !q.convertedToRecord
                                    ? `<button class="btn btn-sm btn-primary" data-qconvert="${q.id}" title="Aprobar y registrar automáticamente como Ingreso">Pasar a Ingreso</button>`
                                    : `<span class="badge badge-emerald">Cobrada ✓</span>`
                                }
                                <button class="btn btn-sm" data-qdup="${q.id}" title="Duplicar cotización">Duplicar</button>
                                <button class="btn btn-sm btn-danger" data-qdel="${q.id}">×</button>
                              </div>
                            </td>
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
  `;

  container.querySelector('#btn-new-quote')?.addEventListener('click', () => openQuoteModal(null, state));

  container.querySelectorAll('[data-qfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      quoteFilter = btn.dataset.qfilter;
      renderQuotes(container, store.getState());
    });
  });

  container.querySelector('#quote-search')?.addEventListener('input', (e) => {
    quoteSearch = e.target.value;
    renderQuotes(container, store.getState());
  });

  container.querySelectorAll('[data-qstatus]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      store.setQuoteStatus(e.target.dataset.qstatus, e.target.value);
      showToast('Estado de cotización actualizado.');
    });
  });

  container.querySelectorAll('[data-qview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = state.quotes.find((x) => x.id === btn.dataset.qview);
      if (q) openQuotePreviewModal(q, state);
    });
  });

  container.querySelectorAll('[data-qedit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = state.quotes.find((x) => x.id === btn.dataset.qedit);
      if (q) openQuoteModal(q, state);
    });
  });

  container.querySelectorAll('[data-qdup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const copy = store.duplicateQuote(btn.dataset.qdup);
      if (copy) showToast(`Cotización duplicada como ${copy.id}.`);
    });
  });

  container.querySelectorAll('[data-qdel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (confirm('¿Eliminar esta cotización?')) {
        store.deleteQuote(btn.dataset.qdel);
        showToast('Cotización eliminada.', 'info');
      }
    });
  });

  container.querySelectorAll('[data-qconvert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = state.quotes.find((x) => x.id === btn.dataset.qconvert);
      if (!q) return;
      const calc = calculateQuoteTotals(q);
      const today = new Date().toISOString().slice(0, 10);

      openModal({
        title: `Registrar Ingreso desde ${q.id}`,
        bodyHtml: `
          <form id="conv-form" class="stack-md">
            <div class="callout emerald">
              Se marcará la cotización <strong>${escapeHtml(q.id)}</strong> como <strong>Aprobada</strong> y se registrará un ingreso por <strong class="mono">${fmtCurrency(calc.total, sym)}</strong> de <strong>${escapeHtml(q.clientName)}</strong>.
            </div>
            <div class="form-grid">
              <div class="field">
                <label>Fecha del Cobro *</label>
                <input type="date" name="date" value="${today}" required />
              </div>
              <div class="field">
                <label>Forma de Pago</label>
                <select name="paymentMethod">
                  ${PAYMENT_METHODS.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="flex-between">
              <span></span>
              <button type="submit" class="btn btn-primary">Confirmar y Registrar Ingreso</button>
            </div>
          </form>
        `,
        onMount: (body, close) => {
          body.querySelector('#conv-form')?.addEventListener('submit', (ev) => {
            ev.preventDefault();
            const fd = new FormData(ev.target);
            const res = store.convertQuoteToIncome(q.id, fd.get('paymentMethod'), fd.get('date'));
            if (res.ok) {
              showToast(`¡Listo! Ingreso ${res.record.id} registrado automáticamente.`);
              close();
            }
          });
        },
      });
    });
  });
}
