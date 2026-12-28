(function () {
  var css = function (v) { return getComputedStyle(document.body).getPropertyValue(v).trim(); };
  var charts = [];
  var fmt = function (v, d) { return Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };

  // Draws each bar's value just past its end, so no bar depends on color alone.
  var valueLabels = {
    id: 'valueLabels',
    afterDatasetsDraw: function (chart, args, opts) {
      var ctx = chart.ctx, d = opts.decimals || 0;
      ctx.save();
      ctx.font = '700 12px "Open Sans", sans-serif';
      ctx.fillStyle = css('--fg'); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      chart.data.datasets.forEach(function (ds, i) {
        chart.getDatasetMeta(i).data.forEach(function (bar, j) {
          if (ds.data[j] == null) return;
          ctx.fillText(fmt(ds.data[j], d), bar.x + 8, bar.y);
        });
      });
      ctx.restore();
    }
  };

  function build(canvas, animate) {
    var cfg = JSON.parse(canvas.dataset.chart), n = cfg.labels.length, multi = cfg.datasets.length > 1;
    var datasets = cfg.datasets.map(function (d) {
      return { label: d.label, data: d.data, backgroundColor: css('--s' + d.series), borderRadius: 4, borderSkipped: false,
               barPercentage: cfg.stacked ? 0.7 : 0.85, categoryPercentage: 0.8 };
    });
    var chart = new Chart(canvas, {
      type: 'bar',
      data: { labels: cfg.labels, datasets: datasets },
      options: {
        indexAxis: 'y', responsive: true, maintainAspectRatio: false,
        layout: { padding: { right: 64 } },
        animation: animate === false ? false : { duration: 900, easing: 'easeOutQuart' },
        animations: animate === false ? {} : { x: { delay: function (c) { return c.dataIndex * 70; } } },
        scales: {
          x: { stacked: cfg.stacked, display: false, beginAtZero: true, max: cfg.max },
          y: { stacked: cfg.stacked, grid: { display: false }, border: { color: css('--line') },
               ticks: { color: css('--fg'), font: { size: 13 }, autoSkip: false } }
        },
        plugins: {
          valueLabels: { decimals: cfg.decimals },
          legend: { display: multi, position: 'top', align: 'start',
                    labels: { color: css('--fg'), usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 10, boxHeight: 10 } },
          tooltip: { backgroundColor: '#262d31', callbacks: {
            label: function (c) { return c.dataset.label + ': ' + fmt(c.parsed.x, cfg.decimals) + (cfg.unit || ''); },
            footer: function (items) { return cfg.tips ? cfg.tips[items[0].dataIndex] || '' : ''; }
          } }
        }
      },
      plugins: [valueLabels]
    });
    if (charts.indexOf(canvas) < 0) charts.push(canvas);
  }

  function init() {
    var cs = document.querySelectorAll('canvas[data-chart]');
    if (!('IntersectionObserver' in window)) { cs.forEach(build); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); build(e.target); } });
    }, { rootMargin: '0px 0px -10% 0px' });
    cs.forEach(function (c) { io.observe(c); });
  }

  // Re-color when the theme toggle flips the html.dark class.
  new MutationObserver(function () { charts.forEach(function (cv) { var old = Chart.getChart(cv); if (old) old.destroy(); build(cv, false); }); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  Chart.defaults.font.family = '"Open Sans", sans-serif';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) Chart.defaults.animation = false;
  init();
})();
