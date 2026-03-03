/**
 * OSRS Flip Monitor — Canvas Chart Module
 * Draws sparklines and full historical price charts.
 */

const Chart = (() => {

    const COLORS = {
        lineHigh: '#60a5fa',
        lineLow: '#f5ce48',
        avgLine: 'rgba(154, 150, 144, 0.5)',
        minLine: 'rgba(74, 222, 128, 0.4)',
        currentLine: 'rgba(248, 113, 113, 0.6)',
        gridLine: 'rgba(255, 255, 255, 0.04)',
        text: '#9a9690',
        sparkUp: '#4ade80',
        sparkDown: '#f87171',
        sparkNeutral: '#f5ce48',
        areaHigh: 'rgba(96, 165, 250, 0.08)',
        areaLow: 'rgba(245, 206, 72, 0.08)',
    };

    /**
     * Draw a sparkline on a small canvas element.
     * @param {HTMLCanvasElement} canvas
     * @param {Array} data - Array of { low } objects
     */
    function drawSparkline(canvas, data) {
        if (!canvas || !data || data.length < 2) return;

        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const w = rect.width;
        const h = rect.height;
        const padding = 2;

        const prices = data.map(d => d.low).filter(v => v);
        if (prices.length < 2) return;

        const min = Math.min(...prices);
        const max = Math.max(...prices);
        const range = max - min || 1;

        // Determine color based on trend
        const first = prices[0];
        const last = prices[prices.length - 1];
        let color = COLORS.sparkNeutral;
        if (last < first * 0.98) color = COLORS.sparkDown;
        else if (last > first * 1.02) color = COLORS.sparkUp;

        const stepX = (w - padding * 2) / (prices.length - 1);

        // Draw gradient area
        ctx.beginPath();
        ctx.moveTo(padding, h - padding);
        for (let i = 0; i < prices.length; i++) {
            const x = padding + i * stepX;
            const y = h - padding - ((prices[i] - min) / range) * (h - padding * 2);
            ctx.lineTo(x, y);
        }
        ctx.lineTo(padding + (prices.length - 1) * stepX, h - padding);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, color.replace(')', ', 0.15)').replace('rgb', 'rgba'));
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fill();

        // Draw line
        ctx.beginPath();
        for (let i = 0; i < prices.length; i++) {
            const x = padding + i * stepX;
            const y = h - padding - ((prices[i] - min) / range) * (h - padding * 2);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.lineJoin = 'round';
        ctx.stroke();

        // Draw current price dot
        const lastX = padding + (prices.length - 1) * stepX;
        const lastY = h - padding - ((last - min) / range) * (h - padding * 2);
        ctx.beginPath();
        ctx.arc(lastX, lastY, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
    }

    /**
     * Draw a full historical price chart on a canvas element (inside the modal).
     * @param {HTMLCanvasElement} canvas
     * @param {Array} chartData  - Array of { timestamp, low, high, volume }
     * @param {Object} analysis  - { currentPrice, histMin, histMax, histAvg }
     */
    function drawDetailChart(canvas, chartData, analysis) {
        if (!canvas || !chartData || chartData.length < 2) return;

        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();

        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const w = rect.width;
        const h = rect.height;
        const padding = { top: 20, right: 20, bottom: 40, left: 70 };
        const chartW = w - padding.left - padding.right;
        const chartH = h - padding.top - padding.bottom;

        // Get price range from both high and low
        const allPrices = chartData.flatMap(d => [d.low, d.high]).filter(v => v);
        if (allPrices.length === 0) return;

        const dataMin = Math.min(...allPrices);
        const dataMax = Math.max(...allPrices);
        const priceRange = dataMax - dataMin || 1;
        const yMin = dataMin - priceRange * 0.05;
        const yMax = dataMax + priceRange * 0.05;
        const yRange = yMax - yMin;

        const toX = (i) => padding.left + (i / (chartData.length - 1)) * chartW;
        const toY = (price) => padding.top + (1 - (price - yMin) / yRange) * chartH;

        // --- Grid lines and labels ---
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.font = '11px Inter, sans-serif';
        ctx.fillStyle = COLORS.text;

        const gridLines = 5;
        for (let i = 0; i <= gridLines; i++) {
            const price = yMin + (yRange / gridLines) * i;
            const y = toY(price);

            // Grid line
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(w - padding.right, y);
            ctx.strokeStyle = COLORS.gridLine;
            ctx.lineWidth = 1;
            ctx.stroke();

            // Price label
            ctx.fillStyle = COLORS.text;
            ctx.fillText(formatGp(Math.round(price)), padding.left - 8, y);
        }

        // --- Date labels ---
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const dateStep = Math.max(1, Math.floor(chartData.length / 6));
        for (let i = 0; i < chartData.length; i += dateStep) {
            const x = toX(i);
            const date = new Date(chartData[i].timestamp * 1000);
            const label = `${date.getDate()}/${date.getMonth() + 1}`;
            ctx.fillStyle = COLORS.text;
            ctx.fillText(label, x, h - padding.bottom + 10);
        }

        // --- Average line (dashed) ---
        if (analysis.histAvg) {
            const avgY = toY(analysis.histAvg);
            ctx.beginPath();
            ctx.setLineDash([6, 4]);
            ctx.moveTo(padding.left, avgY);
            ctx.lineTo(w - padding.right, avgY);
            ctx.strokeStyle = COLORS.avgLine;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.setLineDash([]);

            // Label
            ctx.fillStyle = COLORS.avgLine;
            ctx.textAlign = 'left';
            ctx.fillText('AVG', w - padding.right + 4, avgY);
        }

        // --- Min line (dashed, green) ---
        if (analysis.histMin) {
            const minY = toY(analysis.histMin);
            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.moveTo(padding.left, minY);
            ctx.lineTo(w - padding.right, minY);
            ctx.strokeStyle = COLORS.minLine;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = COLORS.minLine;
            ctx.textAlign = 'left';
            ctx.fillText('MIN', w - padding.right + 4, minY);
        }

        // --- Price area fills ---
        // Low price area
        ctx.beginPath();
        ctx.moveTo(toX(0), toY(chartData[0].low || dataMin));
        for (let i = 0; i < chartData.length; i++) {
            if (chartData[i].low) ctx.lineTo(toX(i), toY(chartData[i].low));
        }
        ctx.lineTo(toX(chartData.length - 1), padding.top + chartH);
        ctx.lineTo(toX(0), padding.top + chartH);
        ctx.closePath();
        ctx.fillStyle = COLORS.areaLow;
        ctx.fill();

        // --- Price lines ---
        // High price line
        drawLine(ctx, chartData, 'high', toX, toY, COLORS.lineHigh, 1.5);

        // Low price line (thicker, more prominent)
        drawLine(ctx, chartData, 'low', toX, toY, COLORS.lineLow, 2);

        // --- Current price indicator ---
        if (analysis.currentPrice) {
            const cpY = toY(analysis.currentPrice);
            ctx.beginPath();
            ctx.setLineDash([3, 3]);
            ctx.moveTo(padding.left, cpY);
            ctx.lineTo(w - padding.right, cpY);
            ctx.strokeStyle = COLORS.currentLine;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.setLineDash([]);

            // Current price dot
            ctx.beginPath();
            ctx.arc(w - padding.right, cpY, 4, 0, Math.PI * 2);
            ctx.fillStyle = '#f87171';
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.5)';
            ctx.lineWidth = 1;
            ctx.stroke();
        }

        // --- Legend ---
        const legendY = padding.top - 6;
        const legends = [
            { color: COLORS.lineLow, label: 'Precio de compra (low)' },
            { color: COLORS.lineHigh, label: 'Precio de venta (high)' },
        ];
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '10px Inter, sans-serif';
        let legendX = padding.left;
        for (const leg of legends) {
            ctx.beginPath();
            ctx.moveTo(legendX, legendY);
            ctx.lineTo(legendX + 16, legendY);
            ctx.strokeStyle = leg.color;
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.fillStyle = COLORS.text;
            ctx.fillText(leg.label, legendX + 20, legendY);
            legendX += ctx.measureText(leg.label).width + 40;
        }

        // Store chart info for tooltip interaction
        canvas._chartMeta = { chartData, toX, toY, padding, w, h, chartW, analysis };
    }

    /** Helper to draw a price line from chart data */
    function drawLine(ctx, data, key, toX, toY, color, width) {
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < data.length; i++) {
            const val = data[i][key];
            if (!val) continue;
            const x = toX(i);
            const y = toY(val);
            if (!started) {
                ctx.moveTo(x, y);
                started = true;
            } else {
                ctx.lineTo(x, y);
            }
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
    }

    /**
     * Setup interactive tooltip for the detail chart.
     * @param {HTMLCanvasElement} canvas
     * @param {HTMLElement} tooltip
     */
    function setupTooltip(canvas, tooltip) {
        canvas.addEventListener('mousemove', (e) => {
            const meta = canvas._chartMeta;
            if (!meta) return;

            const rect = canvas.getBoundingClientRect();
            const mouseX = e.clientX - rect.left;
            const mouseY = e.clientY - rect.top;

            // Check if mouse is in chart area
            if (mouseX < meta.padding.left || mouseX > meta.w - meta.padding.right) {
                tooltip.classList.add('hidden');
                return;
            }

            // Find closest data point
            const ratio = (mouseX - meta.padding.left) / meta.chartW;
            const idx = Math.round(ratio * (meta.chartData.length - 1));
            const point = meta.chartData[Math.max(0, Math.min(idx, meta.chartData.length - 1))];
            if (!point) return;

            const date = new Date(point.timestamp * 1000);
            const dateStr = date.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });

            tooltip.innerHTML = `
                <strong>${dateStr}</strong><br>
                🟡 Compra: <b>${formatGp(point.low)}</b><br>
                🔵 Venta: <b>${formatGp(point.high)}</b><br>
                📊 Vol: <b>${formatNumber(point.volume)}</b>
            `;
            tooltip.classList.remove('hidden');

            // Position tooltip
            const tooltipW = tooltip.offsetWidth;
            let tx = mouseX + 15;
            if (tx + tooltipW > rect.width - 10) tx = mouseX - tooltipW - 15;
            tooltip.style.left = tx + 'px';
            tooltip.style.top = (mouseY - 30) + 'px';
        });

        canvas.addEventListener('mouseleave', () => {
            tooltip.classList.add('hidden');
        });
    }

    /** Format GP values */
    function formatGp(value) {
        if (!value) return '—';
        if (value >= 1_000_000_000) return (value / 1_000_000_000).toFixed(1) + 'B';
        if (value >= 1_000_000) return (value / 1_000_000).toFixed(1) + 'M';
        if (value >= 1_000) return (value / 1_000).toFixed(1) + 'K';
        return value.toLocaleString();
    }

    function formatNumber(n) {
        if (!n) return '0';
        return n.toLocaleString();
    }

    return {
        drawSparkline,
        drawDetailChart,
        setupTooltip,
        formatGp,
        formatNumber,
    };
})();
