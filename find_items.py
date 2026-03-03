import requests

headers = {'User-Agent': 'OSRS-Flip-Monitor-Dev'}
resp = requests.get('https://prices.runescape.wiki/api/v1/osrs/mapping', headers=headers)
data = resp.json()
keywords = ['torva', 'oathplate', 'ancestral', 'rancour', 'avernic', 'soulreaper', 'ultor']
matches = [i for i in data if any(k in i['name'].lower() for k in keywords)]
with open('item_ids.txt', 'w') as f:
    for i in sorted(matches, key=lambda x: x['name']):
        f.write(f"ID={i['id']} NAME={i['name']} LIMIT={i.get('limit', '?')}\n")
print("Done, see item_ids.txt")
