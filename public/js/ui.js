/**
 * OSRS Flip Monitor — UI Rendering Module v2
 * Tab-aware rendering with context-specific card layouts.
 */

const UI = (() => {

    const el = {
        loadingState: () => document.getElementById('loading-state'),
        errorState: () => document.getElementById('error-state'),
        emptyState: () => document.getElementById('empty-state'),
        errorMessage: () => document.getElementById('error-message'),
        itemsGrid: () => document.getElementById('items-grid'),
        loadMoreContainer: () => document.getElementById('load-more-container'),
        btnLoadMore: () => document.getElementById('btn-load-more'),
        updateText: () => document.getElementById('update-text'),
        statTotal: () => document.getElementById('stat-total'),
        statOpportunities: () => document.getElementById('stat-opportunities'),
        statCrashes: () => document.getElementById('stat-crashes'),
        statRecovering: () => document.getElementById('stat-recovering'),
        modal: () => document.getElementById('item-modal'),
        tabDescText: () => document.getElementById('tab-desc-text'),
    };

    let currentPage = 0;
    const PAGE_SIZE = 30;
    let currentFilteredData = [];
    let currentTab = 'opportunities';

    const TAB_DESCRIPTIONS = {
        opportunities: '🎯 Ítems con precio cerca de su <strong>mínimo histórico de 90 días</strong>. Cuanto mayor el score, más cerca del piso está.',
        profit: '💰 Ítems ordenados por <strong>ganancia potencial por slot de GE</strong> (margen GP × buy limit en 4h). Aquí ves dónde poner tu cash para máximo retorno.',
        crash: '📉 Ítems que tuvieron una <strong>caída brusca reciente</strong> (>5% en los últimos días). Si históricamente se recuperan, son oportunidades de compra en pánico.',
        recovery: '📈 Ítems que ya <strong>tocaron fondo y están subiendo</strong>. Confirmación de tendencia alcista — menos riesgo que comprar en caída libre.',
    };

    function setTab(tab) {
        currentTab = tab;
        el.tabDescText().innerHTML = TAB_DESCRIPTIONS[tab] || '';

        // Show/hide score slider (only relevant for opportunities tab)
        const scoreGroup = document.getElementById('filter-group-score');
        if (scoreGroup) {
            scoreGroup.style.display = tab === 'opportunities' ? '' : 'none';
        }
    }

    function showLoading() {
        el.loadingState().classList.remove('hidden');
        el.errorState().classList.add('hidden');
        el.emptyState().classList.add('hidden');
        el.itemsGrid().classList.add('hidden');
        el.loadMoreContainer().classList.add('hidden');
    }

    function showError(message) {
        el.loadingState().classList.add('hidden');
        el.errorState().classList.remove('hidden');
        el.emptyState().classList.add('hidden');
        el.itemsGrid().classList.add('hidden');
        el.loadMoreContainer().classList.add('hidden');
        el.errorMessage().textContent = message || 'Error al cargar datos';
    }

    function renderDashboard(opportunities) {
        el.loadingState().classList.add('hidden');
        el.errorState().classList.add('hidden');

        if (!opportunities || opportunities.length === 0) {
            el.emptyState().classList.remove('hidden');
            el.itemsGrid().classList.add('hidden');
            el.loadMoreContainer().classList.add('hidden');
            return;
        }

        el.emptyState().classList.add('hidden');
        el.itemsGrid().classList.remove('hidden');

        currentFilteredData = opportunities;
        currentPage = 0;
        el.itemsGrid().innerHTML = '';
        _renderPage();
    }

    function _renderPage() {
        const grid = el.itemsGrid();
        const start = currentPage * PAGE_SIZE;
        const end = Math.min(start + PAGE_SIZE, currentFilteredData.length);
        const items = currentFilteredData.slice(start, end);

        items.forEach((item, i) => {
            const card = _createItemCard(item, start + i);
            grid.appendChild(card);
        });

        currentPage++;

        if (end < currentFilteredData.length) {
            el.loadMoreContainer().classList.remove('hidden');
        } else {
            el.loadMoreContainer().classList.add('hidden');
        }
    }

    /**
     * Create a context-aware item card based on current tab.
     */
    function _createItemCard(item, index) {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.style.animationDelay = `${(index % PAGE_SIZE) * 25}ms`;
        card.dataset.itemId = item.id;

        const iconUrl = API.getIconUrl(item.icon);

        // Build tab-specific content
        let primaryMetric = '';
        let secondaryInfo = '';
        let badgeHtml = '';

        switch (currentTab) {
            case 'opportunities':
                badgeHtml = _scoreBadge(item.score);
                primaryMetric = `
                    <div class="card-metric-row">
                        <span class="metric-label">Posición en rango</span>
                        <span class="metric-value">${item.positionInRange}% <span class="metric-hint">(0%=mínimo)</span></span>
                    </div>`;
                const marginSign = item.marginToAvg >= 0 ? '+' : '';
                const marginClass = item.marginToAvg >= 0 ? 'positive' : 'negative';
                secondaryInfo = `
                    <span class="card-tag ${item.tier === 'strong' ? 'tag-strong' : item.tier === 'good' ? 'tag-good' : 'tag-watch'}">
                        ${item.tier === 'strong' ? 'Fuerte' : item.tier === 'good' ? 'Buena' : 'Vigilar'}
                    </span>
                    <span class="card-stat">Vol: ${Chart.formatNumber(item.avgDailyVolume)}/día</span>
                    <span class="card-margin ${marginClass}">${marginSign}${item.marginToAvg}% al AVG</span>`;
                break;

            case 'profit':
                badgeHtml = `<div class="card-badge profit-badge">${Chart.formatGp(item.profitPerSlot)}<small>gp</small></div>`;
                primaryMetric = `
                    <div class="card-metric-row">
                        <span class="metric-label">Profit por slot (4h)</span>
                        <span class="metric-value profit-value">${Chart.formatGp(item.profitPerSlot)} gp</span>
                    </div>
                    <div class="card-metric-row">
                        <span class="metric-label">Margen unitario</span>
                        <span class="metric-value">${Chart.formatGp(item.marginGp)} gp (${item.marginToAvg > 0 ? '+' : ''}${item.marginToAvg}%)</span>
                    </div>`;
                secondaryInfo = `
                    <span class="card-stat">Limit: ${Chart.formatNumber(item.limit)}</span>
                    <span class="card-stat">Vol: ${Chart.formatNumber(item.avgDailyVolume)}/día</span>
                    <span class="card-stat">Score: ${item.score}</span>`;
                break;

            case 'crash':
                badgeHtml = `<div class="card-badge crash-badge">-${item.crashPct}%</div>`;
                primaryMetric = `
                    <div class="card-metric-row">
                        <span class="metric-label">Caída detectada</span>
                        <span class="metric-value crash-value">-${item.crashPct}%</span>
                    </div>
                    <div class="card-metric-row">
                        <span class="metric-label">Margen al promedio</span>
                        <span class="metric-value">${item.marginToAvg > 0 ? '+' : ''}${item.marginToAvg}%</span>
                    </div>`;
                secondaryInfo = `
                    <span class="card-tag tag-crash">Crash</span>
                    <span class="card-stat">Vol: ${Chart.formatNumber(item.avgDailyVolume)}/día</span>
                    <span class="card-stat">Score: ${item.score}</span>`;
                break;

            case 'recovery':
                badgeHtml = `<div class="card-badge recovery-badge">+${item.recoveryPct}%</div>`;
                primaryMetric = `
                    <div class="card-metric-row">
                        <span class="metric-label">Recuperación</span>
                        <span class="metric-value recovery-value">+${item.recoveryPct}%</span>
                    </div>
                    <div class="card-metric-row">
                        <span class="metric-label">Posición en rango</span>
                        <span class="metric-value">${item.positionInRange}%</span>
                    </div>`;
                secondaryInfo = `
                    <span class="card-tag tag-recovery">Recuperando</span>
                    <span class="card-stat">Vol: ${Chart.formatNumber(item.avgDailyVolume)}/día</span>
                    <span class="card-stat">Score: ${item.score}</span>`;
                break;
        }

        card.innerHTML = `
            <div class="card-top">
                <img class="card-icon" src="${iconUrl}" alt="${item.name}" loading="lazy"
                     onerror="this.style.display='none'">
                <div class="card-info">
                    <div class="card-name" title="${item.name}">${item.name}</div>
                    <div class="card-price">${Chart.formatGp(item.currentPrice)} gp</div>
                </div>
                ${badgeHtml}
            </div>
            <canvas class="card-sparkline" id="spark-${item.id}-${currentTab}"></canvas>
            ${primaryMetric}
            <div class="card-bottom">
                ${secondaryInfo}
            </div>
        `;

        requestAnimationFrame(() => {
            const sparkCanvas = document.getElementById(`spark-${item.id}-${currentTab}`);
            if (sparkCanvas && item.chartData) {
                Chart.drawSparkline(sparkCanvas, item.chartData);
            }
        });

        card.addEventListener('click', () => _openModal(item));
        return card;
    }

    function _scoreBadge(score) {
        const cls = score >= 75 ? 'score-high' : score >= 50 ? 'score-medium' : 'score-low';
        return `<div class="card-score ${cls}">${score}</div>`;
    }

    /**
     * Update stats bar with global counts.
     */
    function updateStats(allOpportunities) {
        const total = allOpportunities.length;
        const opportunities = allOpportunities.filter(o => o.score >= 50).length;
        const crashes = allOpportunities.filter(o => o.crashScore > 0 && o.crashPct > 5).length;
        const recovering = allOpportunities.filter(o => o.recoveryScore > 0 && o.recoveryPct > 2).length;

        _animateCounter(el.statTotal(), total);
        _animateCounter(el.statOpportunities(), opportunities);
        _animateCounter(el.statCrashes(), crashes);
        _animateCounter(el.statRecovering(), recovering);

        // Update tab counts
        const profitCount = allOpportunities.filter(o => o.limit > 0 && o.marginGp > 0).length;
        _setTabCount('tab-count-opportunities', opportunities);
        _setTabCount('tab-count-profit', profitCount);
        _setTabCount('tab-count-crash', crashes);
        _setTabCount('tab-count-recovery', recovering);
    }

    function _setTabCount(id, count) {
        const el = document.getElementById(id);
        if (el) el.textContent = count;
    }

    function _animateCounter(element, target) {
        const start = parseInt(element.textContent) || 0;
        const duration = 600;
        const startTime = performance.now();

        function step(now) {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(start + (target - start) * eased);
            element.textContent = current.toLocaleString();
            if (progress < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
    }

    function updateTimestamp() {
        const now = new Date();
        el.updateText().textContent = `Actualizado: ${now.toLocaleTimeString('es-CL')}`;
    }

    /**
     * Open the item detail modal (kept intact as requested).
     */
    function _openModal(item) {
        const modal = el.modal();

        const iconUrl = API.getIconUrl(item.icon);
        document.getElementById('modal-icon').src = iconUrl;
        document.getElementById('modal-icon').onerror = function () { this.style.display = 'none'; };
        document.getElementById('modal-name').textContent = item.name;
        document.getElementById('modal-examine').textContent = item.examine || '';

        // Score badge
        const scoreBadge = document.getElementById('modal-score-badge');
        const scoreClass = item.score >= 75 ? 'score-high' :
            item.score >= 50 ? 'score-medium' : 'score-low';
        scoreBadge.className = `modal-score-badge ${scoreClass}`;
        document.getElementById('modal-score').textContent = item.score;

        // Stats
        document.getElementById('modal-price').textContent = Chart.formatGp(item.currentPrice) + ' gp';
        document.getElementById('modal-min').textContent = Chart.formatGp(item.histMin) + ' gp';
        document.getElementById('modal-max').textContent = Chart.formatGp(item.histMax) + ' gp';
        document.getElementById('modal-avg').textContent = Chart.formatGp(item.histAvg) + ' gp';

        const marginSign = item.marginToAvg >= 0 ? '+' : '';
        document.getElementById('modal-margin').textContent = `${marginSign}${item.marginToAvg}%`;
        document.getElementById('modal-margin').style.color =
            item.marginToAvg >= 0 ? 'var(--green-400)' : 'var(--red-400)';

        // Profit per slot
        const profitSlotEl = document.getElementById('modal-profit-slot');
        if (profitSlotEl) {
            profitSlotEl.textContent = item.profitPerSlot > 0
                ? Chart.formatGp(item.profitPerSlot) + ' gp'
                : '—';
            profitSlotEl.style.color = item.profitPerSlot > 0 ? 'var(--green-400)' : '';
        }

        document.getElementById('modal-volume').textContent = Chart.formatNumber(item.avgDailyVolume) + '/día';
        document.getElementById('modal-limit').textContent = item.limit ? Chart.formatNumber(item.limit) : '—';

        // Analysis text (enriched with all dimensions)
        const analysisDiv = document.getElementById('modal-analysis');
        const posText = item.positionInRange <= 20 ? 'muy cerca del mínimo' :
            item.positionInRange <= 40 ? 'en la zona baja' :
                item.positionInRange <= 60 ? 'en zona media' :
                    item.positionInRange <= 80 ? 'en zona alta' : 'cerca del máximo';

        let crashInfo = '';
        if (item.crashPct > 5) {
            crashInfo = `<br><br>📉 <strong>Crash detectado:</strong> El precio cayó un <span class="highlight-value">${item.crashPct}%</span> recientemente. `;
            crashInfo += item.marginToAvg > 0
                ? 'Históricamente el precio promedio es mayor, lo que sugiere potencial de recuperación.'
                : 'El precio está por encima del promedio — podría seguir cayendo.';
        }

        let recoveryInfo = '';
        if (item.recoveryPct > 2) {
            recoveryInfo = `<br><br>📈 <strong>En recuperación:</strong> El precio ha subido un <span class="highlight-value">${item.recoveryPct}%</span> desde su mínimo reciente. La tendencia es alcista.`;
        }

        let profitInfo = '';
        if (item.profitPerSlot > 0 && item.limit > 0) {
            profitInfo = `<br><br>💰 <strong>Profit estimado por slot:</strong> <span class="highlight-value">${Chart.formatGp(item.profitPerSlot)} gp</span> (${Chart.formatGp(item.marginGp)} gp/unidad × ${Chart.formatNumber(item.limit)} buy limit).`;
        }

        analysisDiv.innerHTML = `
            <strong>📊 Análisis de Oportunidad</strong><br><br>
            El precio actual de <strong>${item.name}</strong> está
            <span class="highlight-value">${posText}</span>
            de su rango histórico de 90 días
            (posición <span class="highlight-value">${item.positionInRange}%</span> del rango).
            <br><br>
            Está a un <span class="highlight-value">${item.marginToAvg}%</span> del precio promedio
            y a un <span class="highlight-value">${item.marginToMax}%</span> del máximo histórico reciente.
            ${item.avgDailyVolume > 500
                ? `Con un volumen de <span class="highlight-value">${Chart.formatNumber(item.avgDailyVolume)}</span> trades diarios, hay buena liquidez para flipear.`
                : `El volumen es relativamente bajo (<span class="highlight-value">${Chart.formatNumber(item.avgDailyVolume)}</span>/día), así que ten paciencia al comprar/vender.`
            }
            ${profitInfo}
            ${crashInfo}
            ${recoveryInfo}
            ${item.highalch && item.currentPrice < item.highalch
                ? `<br><br>⚠️ <strong>Nota:</strong> El precio actual está por debajo del High Alch value (${Chart.formatGp(item.highalch)} gp), lo que podría indicar un piso natural.`
                : ''
            }
        `;

        // Draw chart
        requestAnimationFrame(() => {
            const chartCanvas = document.getElementById('modal-chart');
            const tooltip = document.getElementById('chart-tooltip');
            Chart.drawDetailChart(chartCanvas, item.chartData, item);
            Chart.setupTooltip(chartCanvas, tooltip);
        });

        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }

    function closeModal() {
        el.modal().classList.add('hidden');
        document.body.style.overflow = '';
    }

    function loadMore() {
        _renderPage();
    }

    function init() {
        // Modal close
        document.getElementById('modal-close').addEventListener('click', closeModal);
        el.modal().addEventListener('click', (e) => {
            if (e.target === el.modal()) closeModal();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeModal();
        });

        // Load more
        el.btnLoadMore().addEventListener('click', loadMore);

        // Set initial tab description
        setTab('opportunities');
    }

    return {
        showLoading,
        showError,
        renderDashboard,
        updateStats,
        updateTimestamp,
        closeModal,
        setTab,
        init,
    };
})();
