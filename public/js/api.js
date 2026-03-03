/**
 * OSRS Flip Monitor — API Client Module
 * Handles all communication with the backend proxy server.
 */

const API = (() => {
    const BASE_URL = '';  // Same origin — served by Flask

    /**
     * Generic fetch wrapper with error handling.
     */
    async function _fetch(endpoint) {
        const resp = await fetch(`${BASE_URL}${endpoint}`);
        if (!resp.ok) {
            throw new Error(`API error ${resp.status}: ${resp.statusText}`);
        }
        return resp.json();
    }

    /**
     * Fetch item mapping (names, ids, limits, icons).
     * @returns {Promise<Array>} Array of item metadata objects.
     */
    async function getMapping() {
        return _fetch('/api/mapping');
    }

    /**
     * Fetch latest prices for all items.
     * @returns {Promise<Object>} { data: { [itemId]: {high, highTime, low, lowTime} } }
     */
    async function getLatestPrices() {
        return _fetch('/api/latest');
    }

    /**
     * Fetch historical time-series for a single item.
     * @param {number} itemId
     * @param {string} timestep - '5m', '1h', '6h', or '24h'
     * @returns {Promise<Object>} { data: [ {timestamp, avgHighPrice, avgLowPrice, highPriceVolume, lowPriceVolume} ] }
     */
    async function getTimeseries(itemId, timestep = '6h') {
        return _fetch(`/api/timeseries/${itemId}?timestep=${timestep}`);
    }

    /**
     * Get the OSRS Wiki icon URL for an item.
     * @param {string} iconName - Icon filename from mapping (e.g. "Abyssal whip.png")
     * @returns {string} Full URL to the item icon.
     */
    function getIconUrl(iconName) {
        if (!iconName) return '';
        // OSRS Wiki stores icons via this pattern
        const encoded = encodeURIComponent(iconName.replace(/ /g, '_'));
        return `https://oldschool.runescape.wiki/images/${encoded}`;
    }

    return {
        getMapping,
        getLatestPrices,
        getTimeseries,
        getIconUrl,
    };
})();
