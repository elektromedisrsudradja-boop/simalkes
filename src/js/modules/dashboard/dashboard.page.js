import { Chart, registerables } from 'chart.js';
import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createBadge } from '../../components/badge.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings } from '../../services/master.service.js';
import { getDashboardData } from '../../services/report.service.js';
import { CONDITION_OPTIONS, CALIBRATION_STATUS_META, optionLabel } from '../../utils/labels.js';

Chart.register(...registerables);
Chart.defaults.font.family = "'Segoe UI', system-ui, -apple-system, sans-serif";
Chart.defaults.color = '#5b6b75';

const COLORS = {
  primary: '#0f5e6e',
  primarySoft: 'rgba(15, 94, 110, 0.12)',
  success: '#1e7e34',
  warning: '#c27a00',
  danger: '#b42318',
  info: '#1d5fa8',
  neutral: '#94a3b0',
  grid: 'rgba(15, 94, 110, 0.08)',
};

const CONDITION_VALUES = ['good', 'minor_damage', 'major_damage', 'unknown'];
const STATUS_VALUES = ['valid', 'due_soon', 'expired', 'no_data'];

const ICONS = {
  box: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  alert: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2-2 2.3-2.3z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
};

let activeCharts = [];

function destroyCharts() {
  for (const chart of activeCharts) {
    try {
      chart.destroy();
    } catch {
      // Abaikan grafik yang sudah lepas dari halaman.
    }
  }
  activeCharts = [];
}

function createChart(container, config) {
  const canvas = el('canvas');
  container.append(canvas);
  const chart = new Chart(canvas, {
    ...config,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: true },
      ...config.options,
    },
  });
  activeCharts.push(chart);
  return chart;
}

function createCenterTextPlugin(label) {
  return {
    id: 'simalkesCenterText',
    afterDraw(chart) {
      const dataset = chart.data.datasets[0];
      if (!dataset) return;
      const total = dataset.data.reduce((sum, value) => sum + (Number(value) || 0), 0);
      const { ctx, chartArea } = chart;
      if (!chartArea) return;
      const x = (chartArea.left + chartArea.right) / 2;
      const y = (chartArea.top + chartArea.bottom) / 2;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#17323b';
      ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(String(total), x, y - 8);
      ctx.fillStyle = '#5b6b75';
      ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(label, x, y + 14);
      ctx.restore();
    },
  };
}

function icon(markup) {
  return el('span', {
    class: 'kpi-icon',
    'aria-hidden': 'true',
    html: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`,
  });
}

function kpiCard({ label, value, foot = '', href, tone = 'primary', iconMarkup, progress = null }) {
  return el(
    'a',
    { class: `kpi-card kpi-${tone}`, href },
    el(
      'div',
      { class: 'kpi-top' },
      el(
        'div',
        { class: 'kpi-text' },
        el('span', { class: 'kpi-label' }, label),
        el('span', { class: 'kpi-value' }, String(value ?? 0))
      ),
      icon(iconMarkup)
    ),
    progress !== null
      ? el(
          'div',
          { class: 'kpi-bar', role: 'presentation' },
          el('span', { style: { width: `${Math.max(0, Math.min(100, progress))}%` } })
        )
      : null,
    foot ? el('span', { class: 'kpi-foot' }, foot) : null
  );
}

function chip(label, value, href, tone = '') {
  return el(
    'a',
    { class: `stat-chip${tone ? ` chip-${tone}` : ''}`, href },
    el('span', { class: 'stat-chip-value' }, String(value ?? 0)),
    el('span', { class: 'stat-chip-label' }, label)
  );
}

function chartCard(title, subtitle, box, wide = false) {
  return el(
    'section',
    { class: `card chart-card${wide ? ' chart-card-wide' : ''}` },
    el(
      'div',
      { class: 'chart-head' },
      el('h2', { class: 'card-title' }, title),
      subtitle ? el('p', { class: 'chart-sub' }, subtitle) : null
    ),
    box
  );
}

function attentionCard(title, tone, items, emptyText, viewAllHref, renderMeta) {
  const list = el('ul', { class: 'attention-list' });
  if (!items.length) {
    list.append(el('li', { class: 'attention-empty' }, emptyText));
  } else {
    for (const item of items) {
      list.append(
        el(
          'li',
          {},
          el(
            'div',
            { class: 'attention-main' },
            el('a', { class: 'link-plain', href: `#/inventaris/${item.id}` }, `${item.inventory_code} — ${item.name}`),
            el('span', { class: 'attention-meta' }, item.room || '—')
          ),
          renderMeta ? renderMeta(item) : null
        )
      );
    }
  }

  return el(
    'section',
    { class: `card attention-card attention-${tone}` },
    el(
      'div',
      { class: 'card-head' },
      el('h2', { class: 'card-title' }, title),
      el('a', { class: 'link-plain', href: viewAllHref }, 'Lihat semua')
    ),
    list
  );
}

export function renderDashboard({ navigate }) {
  let periodMonths = 6;
  let requestId = 0;

  const body = el('div', { class: 'dashboard-body' }, createSkeleton({ lines: 8 }));

  const periodSelect = el(
    'select',
    {},
    el('option', { value: '1' }, '1 bulan terakhir'),
    el('option', { value: '3' }, '3 bulan terakhir'),
    el('option', { value: '6' }, '6 bulan terakhir'),
    el('option', { value: '12' }, '12 bulan terakhir'),
    el('option', { value: '24' }, '24 bulan terakhir')
  );
  periodSelect.value = String(periodMonths);
  const periodField = el(
    'label',
    { class: 'inline-field' },
    el('span', { class: 'field-label' }, 'Periode tren'),
    periodSelect
  );

  periodSelect.addEventListener('change', () => {
    periodMonths = Number(periodSelect.value) || 6;
    load();
  });

  function renderBody(data) {
    destroyCharts();

    if (data.assetsTotal === 0) {
      body.replaceChildren(
        el(
          'div',
          { class: 'card' },
          createEmptyState({
            title: 'Belum ada data untuk dashboard',
            description: 'Tambahkan alat di menu Inventaris agar ringkasan operasional muncul di sini.',
            actionLabel: 'Ke Inventaris',
            onAction: () => navigate('/inventaris'),
          })
        )
      );
      return;
    }

    const maintenanceHref = `#/pemeliharaan?dateFrom=${data.monthStart}&dateTo=${data.monthEnd}`;
    const goodPct = data.assetsTotal ? Math.round((data.conditionCounts.good / data.assetsTotal) * 100) : 0;

    /* ---------- Ringkasan utama ---------- */
    const kpis = el(
      'div',
      { class: 'kpi-grid' },
      kpiCard({
        label: 'Total alat aktif',
        value: data.assetsTotal,
        foot: 'Lihat semua alat',
        href: '#/inventaris',
        tone: 'primary',
        iconMarkup: ICONS.box,
      }),
      kpiCard({
        label: 'Kondisi baik',
        value: data.conditionCounts.good,
        foot: `${goodPct}% dari total alat`,
        href: '#/inventaris?condition=good',
        tone: 'success',
        iconMarkup: ICONS.check,
        progress: goodPct,
      }),
      kpiCard({
        label: 'Wajib kalibrasi',
        value: data.calibrationRequired,
        foot: `${data.statusCounts.valid} valid · ${data.statusCounts.due_soon} mendekati jatuh tempo`,
        href: '#/wajib-kalibrasi',
        tone: 'info',
        iconMarkup: ICONS.shield,
      }),
      kpiCard({
        label: 'Kalibrasi kedaluwarsa',
        value: data.expiredCount,
        foot: data.expiredCount > 0 ? 'Perlu tindakan segera' : 'Tidak ada yang kedaluwarsa',
        href: '#/wajib-kalibrasi?status=expired',
        tone: data.expiredCount > 0 ? 'danger' : 'neutral',
        iconMarkup: ICONS.alert,
      })
    );

    const chips = el(
      'div',
      { class: 'stat-strip' },
      chip('Rusak ringan', data.conditionCounts.minor_damage, '#/inventaris?condition=minor_damage', 'warning'),
      chip('Rusak berat', data.conditionCounts.major_damage, '#/inventaris?condition=major_damage', 'danger'),
      chip('Jatuh tempo ≤ 30 hari', data.dueCounts[30], '#/wajib-kalibrasi?status=due_soon&within=30', 'warning'),
      chip('Jatuh tempo ≤ 60 hari', data.dueCounts[60], '#/wajib-kalibrasi?status=due_soon&within=60', 'warning'),
      chip('Jatuh tempo ≤ 90 hari', data.dueCounts[90], '#/wajib-kalibrasi?status=due_soon&within=90'),
      chip('Belum ada data kalibrasi', data.statusCounts.no_data, '#/wajib-kalibrasi?status=no_data', 'info'),
      chip('Pemeliharaan bulan ini', data.maintenanceThisMonth, maintenanceHref, 'primary')
    );

    /* ---------- Grafik ---------- */
    const conditionBox = el('div', { class: 'chart-box' });
    const conditionTotal = CONDITION_VALUES.reduce((sum, key) => sum + data.conditionCounts[key], 0);
    if (conditionTotal === 0) {
      conditionBox.append(el('p', { class: 'chart-empty' }, 'Belum ada data kondisi alat.'));
    } else {
      createChart(conditionBox, {
        type: 'doughnut',
        data: {
          labels: CONDITION_VALUES.map((value) => optionLabel(CONDITION_OPTIONS, value)),
          datasets: [
            {
              data: CONDITION_VALUES.map((value) => data.conditionCounts[value]),
              backgroundColor: [COLORS.success, COLORS.warning, COLORS.danger, COLORS.neutral],
              borderColor: '#ffffff',
              borderWidth: 2,
              hoverOffset: 6,
            },
          ],
        },
        plugins: [createCenterTextPlugin('alat')],
        options: {
          cutout: '68%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14, font: { size: 12 } },
            },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const value = ctx.parsed || 0;
                  const pct = conditionTotal ? Math.round((value / conditionTotal) * 100) : 0;
                  return ` ${ctx.label}: ${value} alat (${pct}%)`;
                },
              },
            },
          },
          onClick: (event, elements) => {
            if (!elements.length) return;
            navigate(`/inventaris?condition=${CONDITION_VALUES[elements[0].index]}`);
          },
        },
      });
    }

    const statusBox = el('div', { class: 'chart-box' });
    const statusTotal = STATUS_VALUES.reduce((sum, key) => sum + data.statusCounts[key], 0);
    if (statusTotal === 0) {
      statusBox.append(el('p', { class: 'chart-empty' }, 'Belum ada alat wajib kalibrasi.'));
    } else {
      createChart(statusBox, {
        type: 'doughnut',
        data: {
          labels: STATUS_VALUES.map((value) => CALIBRATION_STATUS_META[value].label),
          datasets: [
            {
              data: STATUS_VALUES.map((value) => data.statusCounts[value]),
              backgroundColor: [COLORS.success, COLORS.warning, COLORS.danger, COLORS.info],
              borderColor: '#ffffff',
              borderWidth: 2,
              hoverOffset: 6,
            },
          ],
        },
        plugins: [createCenterTextPlugin('alat wajib')],
        options: {
          cutout: '68%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, padding: 14, font: { size: 12 } },
            },
            tooltip: {
              callbacks: {
                label: (ctx) => {
                  const value = ctx.parsed || 0;
                  const pct = statusTotal ? Math.round((value / statusTotal) * 100) : 0;
                  return ` ${ctx.label}: ${value} alat (${pct}%)`;
                },
              },
            },
          },
          onClick: (event, elements) => {
            if (!elements.length) return;
            navigate(`/wajib-kalibrasi?status=${STATUS_VALUES[elements[0].index]}`);
          },
        },
      });
    }

    const horizontalBarOptions = {
      indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: {
        x: {
          beginAtZero: true,
          ticks: { precision: 0, stepSize: 1 },
          grid: { color: COLORS.grid },
          border: { display: false },
        },
        y: {
          grid: { display: false },
          border: { display: false },
          ticks: { font: { size: 12 } },
        },
      },
    };

    const categoryBox = el('div', { class: 'chart-box' });
    if (!data.categoryData.length) {
      categoryBox.append(el('p', { class: 'chart-empty' }, 'Belum ada data kategori.'));
    } else {
      createChart(categoryBox, {
        type: 'bar',
        data: {
          labels: data.categoryData.map((item) => item.name),
          datasets: [
            {
              label: 'Jumlah alat',
              data: data.categoryData.map((item) => item.count),
              backgroundColor: COLORS.primary,
              hoverBackgroundColor: '#0b4a57',
              borderRadius: 6,
              maxBarThickness: 22,
            },
          ],
        },
        options: {
          ...horizontalBarOptions,
          onClick: (event, elements) => {
            if (!elements.length) return;
            const item = data.categoryData[elements[0].index];
            navigate(item?.id ? `/inventaris?category=${item.id}` : '/inventaris');
          },
        },
      });
    }

    const roomBox = el('div', { class: 'chart-box' });
    if (!data.roomData.length) {
      roomBox.append(el('p', { class: 'chart-empty' }, 'Belum ada data ruangan.'));
    } else {
      createChart(roomBox, {
        type: 'bar',
        data: {
          labels: data.roomData.map((item) => item.name),
          datasets: [
            {
              label: 'Jumlah alat',
              data: data.roomData.map((item) => item.count),
              backgroundColor: COLORS.info,
              hoverBackgroundColor: '#164a82',
              borderRadius: 6,
              maxBarThickness: 22,
            },
          ],
        },
        options: {
          ...horizontalBarOptions,
          onClick: (event, elements) => {
            if (!elements.length) return;
            const item = data.roomData[elements[0].index];
            navigate(item?.id ? `/inventaris?room=${item.id}` : '/inventaris');
          },
        },
      });
    }

    const trendBox = el('div', { class: 'chart-box chart-box-wide' });
    const trendTotal = data.trend.reduce((sum, item) => sum + item.count, 0);
    if (trendTotal === 0) {
      trendBox.append(el('p', { class: 'chart-empty' }, 'Belum ada catatan pemeliharaan pada periode ini.'));
    } else {
      createChart(trendBox, {
        type: 'line',
        data: {
          labels: data.trend.map((item) => item.label),
          datasets: [
            {
              label: 'Catatan pemeliharaan',
              data: data.trend.map((item) => item.count),
              borderColor: COLORS.primary,
              backgroundColor: COLORS.primarySoft,
              fill: true,
              tension: 0.35,
              borderWidth: 2.5,
              pointRadius: 3,
              pointHoverRadius: 6,
              pointBackgroundColor: '#ffffff',
              pointBorderColor: COLORS.primary,
              pointBorderWidth: 2,
            },
          ],
        },
        options: {
          plugins: {
            legend: { display: false },
            tooltip: { callbacks: { label: (ctx) => ` ${ctx.parsed.y} catatan` } },
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: { precision: 0, stepSize: 1 },
              grid: { color: COLORS.grid },
              border: { display: false },
            },
            x: { grid: { display: false }, border: { display: false } },
          },
          onClick: () => navigate('/pemeliharaan'),
        },
      });
    }

    const charts = el(
      'div',
      { class: 'chart-grid' },
      chartCard(
        'Komposisi kondisi alat',
        'Klik bagian grafik untuk membuka daftar alat dengan kondisi tersebut.',
        conditionBox
      ),
      chartCard(
        'Status kalibrasi',
        'Sebaran status masa berlaku alat wajib kalibrasi.',
        statusBox
      ),
      chartCard('Jumlah alat per kategori', 'Klik batang untuk melihat alat di kategori itu.', categoryBox),
      chartCard('Jumlah alat per ruangan', 'Klik batang untuk melihat alat di ruangan itu.', roomBox),
      chartCard(
        `Tren pemeliharaan (${periodMonths} bulan)`,
        'Jumlah catatan pemeliharaan per bulan. Klik grafik untuk membuka menu Pemeliharaan.',
        trendBox,
        true
      )
    );

    /* ---------- Daftar perhatian ---------- */
    const attentionCount =
      data.attention.dueSoon.length +
      data.attention.expired.length +
      data.attention.noData.length +
      data.attention.majorDamage.length;

    const attention = el(
      'div',
      { class: 'dashboard-section' },
      el(
        'div',
        { class: 'section-head' },
        el('h2', { class: 'section-title' }, 'Perlu perhatian'),
        attentionCount > 0
          ? createBadge(`${attentionCount} item`, 'warning')
          : createBadge('Semua aman', 'success')
      ),
      el(
        'div',
        { class: 'attention-grid' },
        attentionCard(
          'Kalibrasi mendekati jatuh tempo',
          'warning',
          data.attention.dueSoon,
          'Tidak ada kalibrasi yang mendekati jatuh tempo.',
          '#/wajib-kalibrasi?status=due_soon',
          (item) => createBadge(`${item.days_remaining} hari lagi`, 'warning')
        ),
        attentionCard(
          'Kalibrasi kedaluwarsa',
          'danger',
          data.attention.expired,
          'Tidak ada kalibrasi yang kedaluwarsa.',
          '#/wajib-kalibrasi?status=expired',
          (item) => createBadge(`Lewat ${Math.abs(item.days_remaining)} hari`, 'danger')
        ),
        attentionCard(
          'Wajib kalibrasi belum ada data',
          'info',
          data.attention.noData,
          'Semua alat wajib kalibrasi sudah punya catatan.',
          '#/wajib-kalibrasi?status=no_data',
          () => createBadge('Belum ada data', 'info')
        ),
        attentionCard(
          'Alat rusak berat',
          'danger',
          data.attention.majorDamage,
          'Tidak ada alat rusak berat.',
          '#/inventaris?condition=major_damage',
          () => createBadge('Rusak berat', 'danger')
        )
      )
    );

    body.replaceChildren(kpis, chips, charts, attention);
  }

  async function load() {
    const id = ++requestId;
    destroyCharts();
    body.replaceChildren(createSkeleton({ lines: 8 }));

    try {
      const [settings, data] = await Promise.all([
        getSettings().catch(() => null),
        getDashboardData({ months: periodMonths }),
      ]);
      if (id !== requestId) return;
      void settings;
      renderBody(data);
    } catch (error) {
      if (id !== requestId) return;
      body.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
    }
  }

  load();

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Dashboard',
      description: 'Ringkasan operasional inventaris, pemeliharaan, dan kalibrasi.',
      actions: periodField,
    }),
    body
  );
}
