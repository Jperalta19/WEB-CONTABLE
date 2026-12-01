import { computeSummary } from './engine/accountingEngine.js';
import { store } from './engine/store.js';
import { icons } from './components/icons.js';
import { escapeHtml, fmtCurrency, openModal, showToast } from './components/ui.js';

import { renderDashboard } from './modules/dashboard.js';
import { renderRecords, openRecordModal } from './modules/records.js';
import { renderQuotes, openQuoteModal } from './modules/quotes.js';
import { renderReports } from './modules/reports.js';

const ROUTES = [
  {
    id: 'dashboard',
    label: 'Inicio',
    subtitle: 'Resumen claro de tus ingresos, gastos y cotizaciones',
    icon: 'dashboard',
    render: renderDashboard,
  },
  {
    id: 'records',
    label: 'Registros Contables',
    subtitle: 'Lleva el control diario de todo lo que entra y sale',
    icon: 'journal',
    render: renderRecords,
  },
  {
    id: 'quotes',
    label: 'Cotizaciones',
    subtitle: 'Crea presupuestos profesionales para enviar o imprimir en PDF',
    icon: 'invoices',
    render: renderQuotes,
  },
  {
    id: 'reports',
    label: 'Reportes y Respaldo',
    subtitle: 'Resumen por categorías, impresión y copia de seguridad',
    icon: 'statements',
    render: renderReports,
  },
];

let currentRouteId = 'dashboard';
let mobileMenuOpen = false;

function navigate(routeId) {
  if (ROUTES.some((r) => r.id === routeId)) {
    currentRouteId = routeId;
    mobileMenuOpen = false;
    renderApp();
  }
}

function openBusinessSettings(state) {
  const b = state.business;
  openModal({
    title: 'Datos de tu Negocio (aparecen en tus Cotizaciones)',
    bodyHtml: `
      <form id="biz-form" class="stack-md">
        <div class="form-grid">
          <div class="field"><label>Nombre de tu Negocio *</label><input name="name" value="${escapeHtml(b.name)}" required /></div>
          <div class="field"><label>ID Fiscal / RNC / NIT / RFC</label><input name="taxId" value="${escapeHtml(b.taxId)}" /></div>
          <div class="field"><label>Teléfono / WhatsApp</label><input name="phone" value="${escapeHtml(b.phone)}" /></div>
          <div class="field"><label>Correo Electrónico</label><input name="email" value="${escapeHtml(b.email)}" /></div>
          <div class="field" style="grid-column: span 2;"><label>Dirección</label><input name="address" value="${escapeHtml(b.address)}" /></div>
          <div class="field"><label>Símbolo de Moneda</label><input name="currencySymbol" value="${escapeHtml(b.currencySymbol)}" placeholder="$ / RD$ / € / S/" /></div>
          <div class="field"><label>Impuesto / IVA por defecto (%)</label><input type="number" step="0.1" min="0" name="defaultTaxRate" value="${b.defaultTaxRate}" /></div>
        </div>
        <div class="field">
          <label>Condiciones por defecto en Cotizaciones</label>
          <textarea name="defaultQuoteTerms" rows="2">${escapeHtml(b.defaultQuoteTerms)}</textarea>
        </div>
        <div class="flex-between mt-12">
          <span class="text-muted" style="font-size:12px;">Estos datos saldrán automáticamente en el encabezado de tus cotizaciones.</span>
          <button type="submit" class="btn btn-primary">Guardar Datos</button>
        </div>
      </form>
    `,
    onMount: (body, close) => {
      body.querySelector('#biz-form')?.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.target);
        store.updateBusiness({
          name: String(fd.get('name')).trim(),
          taxId: String(fd.get('taxId')).trim(),
          phone: String(fd.get('phone')).trim(),
          email: String(fd.get('email')).trim(),
          address: String(fd.get('address')).trim(),
          currencySymbol: String(fd.get('currencySymbol')).trim() || '$',
          defaultTaxRate: Number(fd.get('defaultTaxRate')) || 0,
          defaultQuoteTerms: String(fd.get('defaultQuoteTerms')).trim(),
        });
        showToast('Datos de tu negocio guardados.');
        close();
      });
    },
  });
}

function renderApp() {
  const state = store.getState();
  document.documentElement.setAttribute('data-theme', state.theme || 'light');

  const route = ROUTES.find((r) => r.id === currentRouteId) || ROUTES[0];
  const summary = computeSummary(state.records);
  const sym = state.business.currencySymbol || '$';

  const app = document.getElementById('app');
  app.innerHTML = `
    <aside class="sidebar ${mobileMenuOpen ? 'open' : ''}">
      <div class="sidebar-brand">
        <div class="brand-mark">C</div>
        <div class="brand-info">
          <h1>ContaFácil</h1>
          <span>Registros y Cotizaciones</span>
        </div>
      </div>

      <nav style="margin-top:12px;">
        <ul class="nav-list">
          ${ROUTES.map(
            (item) => `
            <li>
              <button class="nav-btn ${item.id === currentRouteId ? 'active' : ''}" data-route="${item.id}">
                ${icons[item.icon] || ''}
                <span>${escapeHtml(item.label)}</span>
              </button>
            </li>
          `
          ).join('')}
        </ul>
      </nav>

      <div class="sidebar-footer">
        <div class="equation-pill">
          <div class="eq-status">
            <span class="dot ${summary.netBalance >= 0 ? 'ok' : 'err'}"></span>
            <span>Saldo Actual</span>
          </div>
          <div class="mono fw-700" style="color:#f8fafc;font-size:15px;">
            ${fmtCurrency(summary.netBalance, sym)}
          </div>
          <div style="color:#94a3b8;font-size:11px;margin-top:2px;">
            ${state.records.length} registros · ${state.quotes.length} cotizaciones
          </div>
        </div>
      </div>
    </aside>

    <div class="main-col">
      <header class="topbar">
        <div class="topbar-left">
          <button class="mobile-menu-btn" id="btn-mobile-menu" aria-label="Menú">${icons.menu}</button>
          <div class="topbar-title">
            <h2>${escapeHtml(route.label)}</h2>
            <p>${escapeHtml(route.subtitle)}</p>
          </div>
        </div>

        <div class="topbar-actions">
          <button class="company-chip" id="btn-biz-settings" title="Editar datos de tu negocio">
            ${icons.settings}
            <span>${escapeHtml(state.business.name)}</span>
          </button>
          <button class="btn btn-icon" id="btn-toggle-theme" title="Cambiar modo claro/oscuro">
            ${state.theme === 'dark' ? icons.sun : icons.moon}
          </button>
          <button class="btn btn-sm" id="btn-top-quote">${icons.invoices} Nueva Cotización</button>
          <button class="btn btn-primary btn-sm" id="btn-top-record">${icons.plus} Nuevo Registro</button>
        </div>
      </header>

      <main class="content-wrap" id="module-root"></main>
    </div>
  `;

  app.querySelectorAll('[data-route]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });

  app.querySelector('#btn-mobile-menu')?.addEventListener('click', () => {
    mobileMenuOpen = !mobileMenuOpen;
    app.querySelector('.sidebar')?.classList.toggle('open', mobileMenuOpen);
  });

  app.querySelector('#btn-toggle-theme')?.addEventListener('click', () => store.toggleTheme());
  app.querySelector('#btn-biz-settings')?.addEventListener('click', () => openBusinessSettings(state));
  app.querySelector('#btn-top-record')?.addEventListener('click', () => openRecordModal('income', null, state));
  app.querySelector('#btn-top-quote')?.addEventListener('click', () => openQuoteModal(null, state));

  const moduleRoot = app.querySelector('#module-root');
  route.render(moduleRoot, state, navigate);
}

store.subscribe(() => renderApp());
renderApp();
