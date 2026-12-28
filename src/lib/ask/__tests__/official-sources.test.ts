// Which pages count as official, and how they are fetched (offline: every case
// here is refused before any network request).

import { describe, expect, it } from 'vitest';
import { defaultFetchPage, fetchOfficialPage, isAllowedSourceUrl } from '../official-sources';
import { fakeFetchPage, htmlPage } from './helpers';

const TEXT = 'Povolení k nadrozměrné přepravě vydává Ředitelství silnic a dálnic pro přepravy po dálnicích a silnicích I. třídy. Žádost se podává elektronicky a posuzuje se podle trasy, rozměrů a hmotnosti vozidla.';

describe('official means a registered authority domain', () => {
  it.each([
    'https://www.rsd.cz/nadrozmerna-preprava',
    'https://www.mdcr.gov.cz/zakon-361',
    'https://www.ris.bka.gv.at/stvo-42',
    'https://www.gov.pl/web/gddkia/closure',
  ])('accepts %s', (url) => expect(isAllowedSourceUrl(url)).toBe(true));

  it.each([
    ['a lookalike government name', 'https://gov.attacker.example/legal'],
    ['a lookalike subdomain', 'https://admin.attacker.example/legal'],
    ['plain http', 'http://www.rsd.cz/nadrozmerna-preprava'],
    ['an IP host', 'https://10.0.0.1/'],
    ['credentials', 'https://user:pass@www.rsd.cz/'],
    ['a port', 'https://www.rsd.cz:8443/'],
    ['DAJC itself', 'https://www.dajc.eu/driving-bans'],
  ])('refuses %s', (_label, url) => expect(isAllowedSourceUrl(url)).toBe(false));

  it('drops a page whose redirect leaves the registered domains', async () => {
    const url = 'https://www.rsd.cz/nadrozmerna-preprava';
    const fetchPage = fakeFetchPage({ [url]: { html: htmlPage('Moved', TEXT), finalUrl: 'https://gov.attacker.example/copy' } });
    expect(await fetchOfficialPage(url, { fetchPage })).toEqual({ ok: false, reason: 'redirected outside the allowed official sources' });
  });
});

describe('the default fetch is SSRF-safe', () => {
  it('refuses http, unregistered hosts and IP literals before connecting', async () => {
    expect(await defaultFetchPage('http://www.rsd.cz/x')).toEqual({ ok: false, error: 'NOT_HTTPS' });
    expect(await defaultFetchPage('https://gov.attacker.example/legal')).toEqual({ ok: false, error: 'HOST_NOT_ALLOWED' });
    expect(await defaultFetchPage('https://169.254.169.254/latest/meta-data')).toEqual({ ok: false, error: 'IP_LITERAL' });
  });
});
