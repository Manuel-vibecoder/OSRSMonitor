/**
 * OSRS Flip Monitor — Price Analysis Engine v2
 * Scores items across multiple dimensions:
 *  - Opportunity Score (proximity to historical lows)
 *  - Profit per Slot (margin × buy limit)
 *  - Crash Detection (sudden drops that tend to recover)
 *  - Recovery Detection (items bouncing off lows)
 */

const Analysis = (() => {

    /**
     * Analyze an item's time-series data and produce multi-dimensional scores.
     */
    function analyzeItem(item, latestPrice, timeseries) {
        if (!timeseries || timeseries.length < 20) return null;

        const validPoints = timeseries.filter(p => p.avgLowPrice && p.avgHighPrice);
        if (validPoints.length < 15) return null;

        const lowPrices = validPoints.map(p => p.avgLowPrice);
        const highPrices = validPoints.map(p => p.avgHighPrice);

        // Historical stats
        const histMin = Math.min(...lowPrices);
        const histMax = Math.max(...lowPrices);
        const histAvg = lowPrices.reduce((a, b) => a + b, 0) / lowPrices.length;
        const histMedian = getMedian(lowPrices);

        const currentPrice = latestPrice.low || latestPrice.high;
        if (!currentPrice || currentPrice <= 0) return null;

        const range = histMax - histMin;
        if (range <= 0) return null;

        // ===== VOLUME =====
        const totalVolume = validPoints.reduce((sum, p) => {
            return sum + (p.highPriceVolume || 0) + (p.lowPriceVolume || 0);
        }, 0);
        const avgDailyVolume = (totalVolume / validPoints.length) * 4;
        const volumeFactor = Math.min(1, Math.log10(Math.max(1, avgDailyVolume)) / 4);

        // ===== POSITION & MARGINS =====
        const positionInRange = (currentPrice - histMin) / range;
        const marginToAvg = histAvg > 0 ? ((histAvg - currentPrice) / currentPrice) * 100 : 0;
        const marginToMax = histMax > 0 ? ((histMax - currentPrice) / currentPrice) * 100 : 0;

        // ===== 1. OPPORTUNITY SCORE (same as before) =====
        const proximityScore = Math.max(0, Math.min(100, (1 - positionInRange) * 100));
        const belowAvgRatio = histAvg > 0 ? (histAvg - currentPrice) / histAvg : 0;
        const belowAvgBonus = Math.max(0, belowAvgRatio * 40);

        const recent5 = validPoints.slice(-5);
        const recentAvg = recent5.reduce((a, p) => a + p.avgLowPrice, 0) / recent5.length;
        const trendScore = (recentAvg / currentPrice) > 1 ? 5 : 0;

        let oppScore = (proximityScore * 0.55) + (belowAvgBonus * 0.25) + (volumeFactor * 15) + trendScore;
        oppScore = Math.max(0, Math.min(100, oppScore));

        let tier;
        if (oppScore >= 75) tier = 'strong';
        else if (oppScore >= 50) tier = 'good';
        else tier = 'watch';

        // ===== 2. PROFIT PER SLOT (margin × buy limit) =====
        const buyLimit = item.limit || 0;
        const marginGp = Math.max(0, histAvg - currentPrice); // GP margin to avg
        const profitPerSlot = marginGp * buyLimit;
        // Normalised score 0-100 based on log scale
        let profitScore = 0;
        if (profitPerSlot > 0) {
            profitScore = Math.min(100, (Math.log10(profitPerSlot) / 8) * 100);
        }

        // ===== 3. CRASH DETECTOR =====
        // Measure how much the price dropped in the last ~7 days compared to before
        const recentWindow = validPoints.slice(-5);  // ~30h of 6h candles
        const priorWindow = validPoints.slice(-20, -5); // ~60h before that
        let crashScore = 0;
        let crashPct = 0;
        let priorAvg = 0;
        let recentLow = 0;

        if (priorWindow.length >= 5 && recentWindow.length >= 3) {
            priorAvg = priorWindow.reduce((s, p) => s + p.avgLowPrice, 0) / priorWindow.length;
            recentLow = Math.min(...recentWindow.map(p => p.avgLowPrice));
            crashPct = ((priorAvg - recentLow) / priorAvg) * 100;

            if (crashPct > 5) {
                // Significant drop detected
                // Score based on: how big the crash is + volume (bigger crash = bigger opportunity)
                const crashMagnitude = Math.min(1, crashPct / 40); // normalise (40%+ crash = max)
                // Does the item historically recover? Check if avg > current
                const recoveryPotential = histAvg > currentPrice ? 0.3 : 0;
                crashScore = Math.min(100, (crashMagnitude * 60) + (volumeFactor * 20) + (recoveryPotential * 20));
            }
        }

        // ===== 4. RECOVERY DETECTOR =====
        // Items that hit bottom and are starting to climb back
        let recoveryScore = 0;
        let recoveryPct = 0;

        if (validPoints.length >= 10) {
            // Find the minimum in the last 20 candles (~5 days)
            const lookback = validPoints.slice(-20);
            const minIdx = lookback.reduce((mi, p, i, arr) =>
                p.avgLowPrice < arr[mi].avgLowPrice ? i : mi, 0);

            // The minimum should be in the first half of the lookback (not right now)
            // and current price should be above that minimum
            const minPrice = lookback[minIdx].avgLowPrice;
            const pointsAfterMin = lookback.slice(minIdx);

            if (minIdx < lookback.length - 3 && pointsAfterMin.length >= 3) {
                const afterMinAvg = pointsAfterMin.reduce((s, p) => s + p.avgLowPrice, 0) / pointsAfterMin.length;
                recoveryPct = ((afterMinAvg - minPrice) / minPrice) * 100;

                if (recoveryPct > 2 && currentPrice > minPrice) {
                    // Confirmed uptrend from bottom
                    const recoveryMagnitude = Math.min(1, recoveryPct / 25);
                    const stillCheap = positionInRange < 0.4 ? 0.3 : 0; // bonus if still in low zone
                    recoveryScore = Math.min(100,
                        (recoveryMagnitude * 50) + (volumeFactor * 20) + (stillCheap * 30));
                }
            }
        }

        // Chart data
        const chartData = validPoints.map(p => ({
            timestamp: p.timestamp,
            low: p.avgLowPrice,
            high: p.avgHighPrice,
            volume: (p.highPriceVolume || 0) + (p.lowPriceVolume || 0),
        }));

        return {
            // Item info
            id: item.id,
            name: item.name,
            icon: item.icon,
            examine: item.examine,
            members: item.members,
            limit: item.limit || 0,
            highalch: item.highalch,

            // Prices
            currentPrice,
            histMin,
            histMax,
            histAvg: Math.round(histAvg),
            histMedian: Math.round(histMedian),

            // Core analysis
            score: Math.round(oppScore),
            tier,
            positionInRange: Math.round(positionInRange * 100),
            marginToAvg: Math.round(marginToAvg * 10) / 10,
            marginToMax: Math.round(marginToMax * 10) / 10,
            avgDailyVolume: Math.round(avgDailyVolume),
            totalDataPoints: validPoints.length,

            // New metrics
            profitPerSlot: Math.round(profitPerSlot),
            profitScore: Math.round(profitScore),
            marginGp: Math.round(marginGp),

            crashScore: Math.round(crashScore),
            crashPct: Math.round(crashPct * 10) / 10,

            recoveryScore: Math.round(recoveryScore),
            recoveryPct: Math.round(recoveryPct * 10) / 10,

            chartData,
        };
    }

    /**
     * Quick pre-filter.
     */
    function isWorthAnalyzing(item, latestPrice, filters) {
        if (!latestPrice) return false;
        const price = latestPrice.low || latestPrice.high;
        if (!price || price <= 0) return false;

        const minPrice = filters.priceMin || 1000;
        const maxPrice = filters.priceMax || Infinity;
        if (price < minPrice || price > maxPrice) return false;

        if (filters.members === 'members' && !item.members) return false;
        if (filters.members === 'f2p' && item.members) return false;

        const now = Math.floor(Date.now() / 1000);
        const lastTrade = Math.max(latestPrice.highTime || 0, latestPrice.lowTime || 0);
        if (now - lastTrade > 86400) return false;

        return true;
    }

    /**
     * Get items for a specific tab view.
     */
    function getTabData(opportunities, tab, filters) {
        let results = _applyBaseFilters(opportunities, filters);

        switch (tab) {
            case 'opportunities':
                // Filter: only items with score >= minScore
                if (filters.minScore > 0) {
                    results = results.filter(o => o.score >= filters.minScore);
                }
                results.sort((a, b) => b.score - a.score);
                break;

            case 'profit':
                // Filter: must have buy limit and positive margin
                results = results.filter(o => o.limit > 0 && o.marginGp > 0);
                results.sort((a, b) => b.profitPerSlot - a.profitPerSlot);
                break;

            case 'crash':
                // Filter: must have crash detected (score > 0, pct > 5%)
                results = results.filter(o => o.crashScore > 0 && o.crashPct > 5);
                results.sort((a, b) => b.crashPct - a.crashPct);
                break;

            case 'recovery':
                // Filter: must be recovering (score > 0)
                results = results.filter(o => o.recoveryScore > 0 && o.recoveryPct > 2);
                results.sort((a, b) => b.recoveryScore - a.recoveryScore);
                break;
        }

        // Apply custom sorting override if user selected one
        if (filters.sort && filters.sort !== 'default') {
            results = _applySort(results, filters.sort);
        }

        return results;
    }

    function _applyBaseFilters(opportunities, filters) {
        let results = [...opportunities];

        if (filters.search) {
            const q = filters.search.toLowerCase();
            results = results.filter(o => o.name.toLowerCase().includes(q));
        }
        if (filters.priceMin) {
            results = results.filter(o => o.currentPrice >= filters.priceMin);
        }
        if (filters.priceMax) {
            results = results.filter(o => o.currentPrice <= filters.priceMax);
        }
        if (filters.minVolume) {
            results = results.filter(o => o.avgDailyVolume >= filters.minVolume);
        }
        if (filters.members === 'members') {
            results = results.filter(o => o.members);
        } else if (filters.members === 'f2p') {
            results = results.filter(o => !o.members);
        }

        return results;
    }

    function _applySort(results, sortKey) {
        switch (sortKey) {
            case 'score-desc':
                results.sort((a, b) => b.score - a.score);
                break;
            case 'price-desc':
                results.sort((a, b) => b.currentPrice - a.currentPrice);
                break;
            case 'price-asc':
                results.sort((a, b) => a.currentPrice - b.currentPrice);
                break;
            case 'volume-desc':
                results.sort((a, b) => b.avgDailyVolume - a.avgDailyVolume);
                break;
            case 'margin-desc':
                results.sort((a, b) => b.marginToAvg - a.marginToAvg);
                break;
            case 'profit-desc':
                results.sort((a, b) => b.profitPerSlot - a.profitPerSlot);
                break;
            case 'crash-desc':
                results.sort((a, b) => b.crashPct - a.crashPct);
                break;
        }
        return results;
    }

    function getMedian(arr) {
        const sorted = [...arr].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }

    return {
        analyzeItem,
        isWorthAnalyzing,
        getTabData,
    };
})();
