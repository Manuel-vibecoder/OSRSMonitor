"""
OSRS Price Monitor - Backend Proxy Server
Proxies requests to the OSRS Wiki Real-time Prices API,
adding required User-Agent headers and caching responses.
"""

import time
import requests
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

app = Flask(__name__, static_folder='public', static_url_path='')
CORS(app)

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
OSRS_API_BASE = 'https://prices.runescape.wiki/api/v1/osrs'
USER_AGENT = 'osrs-price-monitor - local development tool'
HEADERS = {'User-Agent': USER_AGENT}

# Cache settings (seconds)
CACHE_TTL = {
    'mapping': 86400,    # 24 hours
    'latest': 60,        # 1 minute
    'timeseries': 1800,  # 30 minutes
}

# In-memory cache: key -> (data, timestamp)
_cache: dict[str, tuple] = {}


def _get_cached(key: str, ttl: int):
    """Return cached data if still fresh, else None."""
    if key in _cache:
        data, ts = _cache[key]
        if time.time() - ts < ttl:
            return data
    return None


def _set_cache(key: str, data):
    """Store data in cache with current timestamp."""
    _cache[key] = (data, time.time())


# ---------------------------------------------------------------------------
# API Proxy Routes
# ---------------------------------------------------------------------------
@app.route('/api/mapping')
def api_mapping():
    """Item metadata: names, ids, buy limits, alch values, icons."""
    cached = _get_cached('mapping', CACHE_TTL['mapping'])
    if cached:
        return jsonify(cached)

    resp = requests.get(f'{OSRS_API_BASE}/mapping', headers=HEADERS, timeout=15)
    resp.raise_for_status()
    data = resp.json()
    _set_cache('mapping', data)
    return jsonify(data)


@app.route('/api/latest')
def api_latest():
    """Latest instant-buy/sell prices for all items."""
    cached = _get_cached('latest', CACHE_TTL['latest'])
    if cached:
        return jsonify(cached)

    resp = requests.get(f'{OSRS_API_BASE}/latest', headers=HEADERS, timeout=15)
    resp.raise_for_status()
    data = resp.json()
    _set_cache('latest', data)
    return jsonify(data)


@app.route('/api/timeseries/<int:item_id>')
def api_timeseries(item_id):
    """Historical price data for a single item (6h steps ≈ 90 days)."""
    timestep = request.args.get('timestep', '6h')
    if timestep not in ('5m', '1h', '6h', '24h'):
        timestep = '6h'

    cache_key = f'timeseries_{item_id}_{timestep}'
    cached = _get_cached(cache_key, CACHE_TTL['timeseries'])
    if cached:
        return jsonify(cached)

    resp = requests.get(
        f'{OSRS_API_BASE}/timeseries',
        params={'id': item_id, 'timestep': timestep},
        headers=HEADERS,
        timeout=15,
    )
    resp.raise_for_status()
    data = resp.json()
    _set_cache(cache_key, data)
    return jsonify(data)


# ---------------------------------------------------------------------------
# Static file serving
# ---------------------------------------------------------------------------
@app.route('/')
def serve_index():
    return send_from_directory('public', 'index.html')


@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory('public', path)


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------
if __name__ == '__main__':
    print('\n  ⚔️  OSRS Price Monitor running at http://localhost:5000\n')
    app.run(debug=True, port=5000)
