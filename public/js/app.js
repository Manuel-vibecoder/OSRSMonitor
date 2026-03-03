/**
 * OSRS Flip Monitor — Main Application Entry Point v2
 * Orchestrates data loading, tab management, filtering, and auto-refresh.
 */

const App = (() => {

    let state = {
        mapping: [],
        mappingById: {},
        latestPrices: {},
        opportunities: [],
        activeTab: 'opportunities',
        filters: {
            search: '',
            minScore: 50,
            priceMin: 1000,
            priceMax: null,
            minVolume: 100,
            members: 'all',
            sort: 'default',
        },
        isLoading: false,
        refreshTimer: null,
    };

    const REFRESH_INTERVAL = 5 * 60 * 1000;
    const BATCH_SIZE = 80;
    const BATCH_DELAY = 600;

    async function init() {
        UI.init();
        _setupTabListeners();
        _setupFilterListeners();
        _setupRefreshButton();

        await loadData();
        state.refreshTimer = setInterval(() => loadData(), REFRESH_INTERVAL);
    }

    async function loadData() {
        if (state.isLoading) return;
        state.isLoading = true;

        UI.showLoading();

        try {
            const [mappingData, latestData] = await Promise.all([
                API.getMapping(),
                API.getLatestPrices(),
            ]);

            state.mapping = mappingData;
            state.latestPrices = latestData.data || {};

            state.mappingById = {};
            state.mapping.forEach(item => {
                state.mappingById[item.id] = item;
            });

            const candidates = state.mapping.filter(item => {
                return Analysis.isWorthAnalyzing(item, state.latestPrices[item.id], {
                    priceMin: 500,
                    priceMax: Infinity,
                    members: 'all',
                });
            });

            candidates.sort((a, b) => {
                const pa = state.latestPrices[a.id] || {};
                const pb = state.latestPrices[b.id] || {};
                const ta = Math.max(pa.highTime || 0, pa.lowTime || 0);
                const tb = Math.max(pb.highTime || 0, pb.lowTime || 0);
                return tb - ta;
            });

            const maxItems = Math.min(candidates.length, 500);
            state.opportunities = [];

            for (let i = 0; i < maxItems; i += BATCH_SIZE) {
                const batch = candidates.slice(i, i + BATCH_SIZE);

                const results = await Promise.allSettled(
                    batch.map(async (item) => {
                        try {
                            const tsData = await API.getTimeseries(item.id, '6h');
                            const dataPoints = tsData.data || [];
                            return Analysis.analyzeItem(
                                item,
                                state.latestPrices[item.id],
                                dataPoints
                            );
                        } catch (err) {
                            return null;
                        }
                    })
                );

                for (const result of results) {
                    if (result.status === 'fulfilled' && result.value) {
                        state.opportunities.push(result.value);
                    }
                }

                if (i + BATCH_SIZE < maxItems) {
                    await _sleep(BATCH_DELAY);
                }

                _renderCurrentTab();
            }

            _renderCurrentTab();
            UI.updateTimestamp();

        } catch (err) {
            console.error('Error loading data:', err);
            UI.showError(err.message);
        } finally {
            state.isLoading = false;
            document.getElementById('btn-refresh').classList.remove('spinning');
        }
    }

    function _renderCurrentTab() {
        const filtered = Analysis.getTabData(state.opportunities, state.activeTab, state.filters);
        UI.renderDashboard(filtered);
        UI.updateStats(state.opportunities);
    }

    function _setupTabListeners() {
        const tabBtns = document.querySelectorAll('.tab-btn');
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                tabBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                state.activeTab = btn.dataset.tab;

                // Reset sort to default for the new tab
                state.filters.sort = 'default';
                document.getElementById('filter-sort').value = 'default';

                UI.setTab(state.activeTab);
                _renderCurrentTab();
            });
        });
    }

    function _setupFilterListeners() {
        // Search
        let searchTimeout;
        document.getElementById('filter-search').addEventListener('input', (e) => {
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                state.filters.search = e.target.value;
                _renderCurrentTab();
            }, 300);
        });

        // Score slider
        const scoreSlider = document.getElementById('filter-score');
        const scoreValue = document.getElementById('filter-score-value');
        scoreSlider.addEventListener('input', (e) => {
            const val = parseInt(e.target.value);
            scoreValue.textContent = val;
            state.filters.minScore = val;
            _renderCurrentTab();
        });

        // Price min
        document.getElementById('filter-price-min').addEventListener('change', (e) => {
            state.filters.priceMin = parseInt(e.target.value) || 0;
            _renderCurrentTab();
        });

        // Price max
        document.getElementById('filter-price-max').addEventListener('change', (e) => {
            state.filters.priceMax = parseInt(e.target.value) || null;
            _renderCurrentTab();
        });

        // Volume
        document.getElementById('filter-volume').addEventListener('change', (e) => {
            state.filters.minVolume = parseInt(e.target.value) || 0;
            _renderCurrentTab();
        });

        // Members toggle
        const toggleBtns = document.querySelectorAll('.toggle-btn');
        toggleBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                toggleBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                state.filters.members = btn.dataset.value;
                _renderCurrentTab();
            });
        });

        // Sort
        document.getElementById('filter-sort').addEventListener('change', (e) => {
            state.filters.sort = e.target.value;
            _renderCurrentTab();
        });

        // Clear filters
        document.getElementById('btn-clear-filters').addEventListener('click', () => {
            state.filters = {
                search: '',
                minScore: 50,
                priceMin: 1000,
                priceMax: null,
                minVolume: 100,
                members: 'all',
                sort: 'default',
            };
            document.getElementById('filter-search').value = '';
            document.getElementById('filter-score').value = 50;
            document.getElementById('filter-score-value').textContent = '50';
            document.getElementById('filter-price-min').value = '1000';
            document.getElementById('filter-price-max').value = '';
            document.getElementById('filter-volume').value = '100';
            document.getElementById('filter-sort').value = 'default';
            toggleBtns.forEach(b => b.classList.remove('active'));
            document.getElementById('filter-members-all').classList.add('active');
            _renderCurrentTab();
        });

        // Retry button
        document.getElementById('btn-retry').addEventListener('click', () => loadData());
    }

    function _setupRefreshButton() {
        const btn = document.getElementById('btn-refresh');
        btn.addEventListener('click', () => {
            btn.classList.add('spinning');
            loadData();
        });
    }

    function _sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    return { init };
})();

document.addEventListener('DOMContentLoaded', () => App.init());
