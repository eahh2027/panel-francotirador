"""Actualiza los datos del Panel Francotirador.
- Cada hora: guarda un punto de la dominancia de USDT (CoinGecko).
- Dos veces al día: noticias (RSS) y calendario económico de EE. UU.
Solo usa la biblioteca estándar de Python. Si una fuente falla, conserva los datos anteriores."""
import json, time, re, sys, html, urllib.request, datetime as dt
from xml.etree import ElementTree as ET

UA = {'User-Agent': 'panel-francotirador/1.0 (+github actions)'}

def get(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()

def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)

def save(p, obj, pretty=False):
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1 if pretty else None, separators=None if pretty else (',', ':'))

def usdtd():
    ud = load('data/usdtd.json')
    try:
        g = json.loads(get('https://api.coingecko.com/api/v3/global'))
        v = float(g['data']['market_cap_percentage']['usdt'])
    except Exception as e:
        print('USDT.D: sin datos', e); return
    if not ud.get('factor'):
        # calibra CoinGecko con el último valor copiado de TradingView
        ud['factor'] = round(ud['seed']['60'][-1][4] / v, 6)
        print('USDT.D: factor de calibración', ud['factor'])
    now = int(time.time())
    ud['points'] = (ud.get('points') or [])[-2999:] + [[now, round(v * ud['factor'], 5)]]
    save('data/usdtd.json', ud)
    print('USDT.D:', ud['points'][-1])

ES = {
 'Non-Farm Employment Change': 'Informe de empleo (NFP)', 'Unemployment Rate': 'Tasa de desempleo',
 'CPI m/m': 'Inflación CPI (mensual)', 'CPI y/y': 'Inflación CPI (anual)', 'Core CPI m/m': 'Inflación subyacente CPI',
 'PPI m/m': 'Precios al productor PPI', 'Core PPI m/m': 'PPI subyacente', 'Federal Funds Rate': 'Decisión de tasas de la Fed',
 'FOMC Statement': 'Comunicado de la Fed', 'FOMC Press Conference': 'Conferencia de prensa de la Fed',
 'FOMC Meeting Minutes': 'Minutas de la Fed', 'JOLTS Job Openings': 'Vacantes JOLTS',
 'ISM Manufacturing PMI': 'ISM manufacturero', 'ISM Services PMI': 'ISM servicios',
 'Core PCE Price Index m/m': 'PCE subyacente', 'Advance GDP q/q': 'PIB adelantado', 'Retail Sales m/m': 'Ventas minoristas',
 'Core Retail Sales m/m': 'Ventas minoristas subyacentes', 'Unemployment Claims': 'Solicitudes de desempleo', 'Average Hourly Earnings m/m': 'Salario por hora (mensual)', 'Final GDP q/q': 'PIB final', 'Prelim GDP q/q': 'PIB preliminar', 'Core PCE Price Index y/y': 'PCE subyacente (anual)', 'CB Consumer Confidence': 'Confianza del consumidor (CB)',
 'ADP Non-Farm Employment Change': 'Empleo privado ADP', 'Prelim UoM Consumer Sentiment': 'Confianza del consumidor (Michigan)',
}

def calendar():
    out = []
    for u in ['https://nfs.faireconomy.media/ff_calendar_thisweek.json', 'https://nfs.faireconomy.media/ff_calendar_nextweek.json']:
        try:
            for e in json.loads(get(u)):
                if e.get('country') != 'USD' or e.get('impact') not in ('High', 'Medium'):
                    continue
                t = e.get('title', '')
                note = ' · '.join(x for x in [('Previsión ' + e['forecast']) if e.get('forecast') else '', ('Anterior ' + e['previous']) if e.get('previous') else ''] if x)
                if 'Fed' in t or 'FOMC' in t or 'Powell' in t or 'Warsh' in t:
                    note = (note + ' · ' if note else '') + 'Suele mover fuerte a cripto.'
                out.append({'iso': e['date'], 'title': ES.get(t, t), 'imp': 4 if e['impact'] == 'High' else 3, 'note': note, 'src': 'https://www.forexfactory.com/calendar'})
        except Exception as ex:
            print('calendario: falló', u, ex)
    seen, res = set(), []
    for e in sorted(out, key=lambda x: x['iso']):
        k = (e['iso'], e['title'])
        if k not in seen:
            seen.add(k); res.append(e)
    return res

FEEDS = [('Cointelegraph', 'https://es.cointelegraph.com/rss'), ('CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/')]
KEYS = re.compile(r'bitcoin|btc|ether|eth\b|solana|\bsol\b|fed|tasas|rates|etf|stablecoin|usdt|tether|sec\b|inflaci|cpi|liquidat', re.I)

def news():
    items = []
    now = dt.datetime.now(dt.timezone.utc)
    for tag, u in FEEDS:
        try:
            root = ET.fromstring(get(u))
            for it in root.iter('item'):
                title = html.unescape((it.findtext('title') or '').strip())
                if not title or not KEYS.search(title):
                    continue
                desc = re.sub(r'<[^>]+>', ' ', html.unescape(it.findtext('description') or ''))
                desc = re.sub(r'\s+', ' ', desc).strip()
                if len(desc) > 180:
                    desc = desc[:177].rsplit(' ', 1)[0] + '…'
                try:
                    d = dt.datetime.strptime((it.findtext('pubDate') or '').strip()[:25], '%a, %d %b %Y %H:%M:%S')
                    d = d.replace(tzinfo=dt.timezone.utc)
                except Exception:
                    d = now
                if (now - d).days > 2:
                    continue
                items.append({'tag': tag, 'd': d.strftime('%d/%m %H:%M UTC'), 'ts': d.timestamp(), 'title': title, 'text': desc, 'src': (it.findtext('link') or '').strip()})
        except Exception as ex:
            print('noticias: falló', u, ex)
    items.sort(key=lambda x: -x['ts'])
    for x in items:
        x.pop('ts', None)
    return items[:9]

def feed(force=False):
    f = load('data/feed.json')
    last = dt.datetime.fromisoformat(f.get('updated', '2000-01-01T00:00:00Z').replace('Z', '+00:00'))
    if not force and (dt.datetime.now(dt.timezone.utc) - last).total_seconds() < 11 * 3600:
        print('noticias y calendario: aún vigentes'); return
    cal, nw = calendar(), news()
    if cal:
        f['calendar'] = cal
    if nw:
        f['news'] = nw
    if cal or nw:
        f['updated'] = dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        save('data/feed.json', f, pretty=True)
        print('noticias:', len(nw), 'calendario:', len(cal))

if __name__ == '__main__':
    usdtd()
    feed(force='--feed' in sys.argv)
