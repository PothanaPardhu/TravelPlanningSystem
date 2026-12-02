import { getCache, setCache } from './cache.js';
import { CURRENCY_RATES_FROM_INR, DESTINATION_IMAGES, SEED_DESTINATIONS } from '../data/seedData.js';
import { getDestinationExtraMeta } from '../data/destinationMeta.js';

async function fetchJson(url, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'TravelGenie/2.0 (https://travelgenie.app)' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export async function convertCurrencyLive({ from = 'INR', to = 'USD', amount = 1000 }) {
  const f = String(from || 'INR').toUpperCase();
  const t = String(to || 'USD').toUpperCase();
  const numAmount = Math.max(0, Number(amount || 0));

  if (f === t) {
    return {
      from: f,
      to: t,
      amount: numAmount,
      converted: Number(numAmount.toFixed(2)),
      rate: 1,
      source: 'identity',
      date: new Date().toISOString().slice(0, 10),
    };
  }

  const cacheKey = `fx:${f}:${t}`;
  const cached = getCache(cacheKey);
  if (cached) {
    return {
      from: f,
      to: t,
      amount: numAmount,
      converted: Number((numAmount * cached.rate).toFixed(2)),
      rate: cached.rate,
      source: cached.source,
      date: cached.date,
    };
  }

  try {
    const data = await fetchJson(`https://api.frankfurter.app/latest?from=${encodeURIComponent(f)}&to=${encodeURIComponent(t)}`);
    const rate = Number(data?.rates?.[t]);
    if (rate > 0) {
      const entry = { rate, source: 'frankfurter', date: data.date || new Date().toISOString().slice(0, 10) };
      setCache(cacheKey, entry, 1000 * 60 * 60 * 4);
      return {
        from: f,
        to: t,
        amount: numAmount,
        converted: Number((numAmount * rate).toFixed(2)),
        ...entry,
      };
    }
  } catch {
    // Deterministic fallback via INR pivot
  }

  const fromRateInr = CURRENCY_RATES_FROM_INR[f] || CURRENCY_RATES_FROM_INR.USD;
  const toRateInr = CURRENCY_RATES_FROM_INR[t] || CURRENCY_RATES_FROM_INR.USD;
  const fallbackRate = Number((toRateInr / fromRateInr).toFixed(6));
  return {
    from: f,
    to: t,
    amount: numAmount,
    converted: Number((numAmount * fallbackRate).toFixed(2)),
    rate: fallbackRate,
    source: 'fallback',
    date: new Date().toISOString().slice(0, 10),
  };
}

export async function getCountryQuickFacts(countryName = 'India', destinationName = '') {
  const cleanCountry = String(countryName || 'India').trim();
  const extra = getDestinationExtraMeta(destinationName || cleanCountry);
  const cacheKey = `country:${cleanCountry.toLowerCase()}`;
  const cached = getCache(cacheKey);
  if (cached) {
    return { ...cached, plugType: extra.plugType, visaNote: extra.visaNote };
  }

  try {
    const data = await fetchJson(
      `https://restcountries.com/v3.1/name/${encodeURIComponent(cleanCountry)}?fields=name,currencies,languages,timezones,car,flags,capital,region`
    );
    const c = Array.isArray(data) ? data[0] : null;
    if (c) {
      const currencyEntry = Object.entries(c.currencies || {})[0];
      const info = {
        country: c.name?.common || cleanCountry,
        flagUrl: c.flags?.svg || c.flags?.png || '',
        capital: Array.isArray(c.capital) ? c.capital[0] : '',
        region: c.region || '',
        currency: currencyEntry ? `${currencyEntry[0]} (${currencyEntry[1]?.symbol || ''})` : 'Local Currency',
        languages: Object.values(c.languages || {}).slice(0, 3).join(', ') || 'English',
        timezone: extra.timezone || (c.timezones || [])[0] || 'UTC',
        drivingSide: c.car?.side ? (c.car.side === 'left' ? 'Left' : 'Right') : extra.drivingSide,
        plugType: extra.plugType,
        visaNote: extra.visaNote,
        source: 'restcountries',
      };
      setCache(cacheKey, info, 1000 * 60 * 60 * 24);
      return info;
    }
  } catch {
    // Seed fallback
  }

  return {
    country: cleanCountry,
    flagUrl: '',
    capital: '',
    region: '',
    currency: SEED_DESTINATIONS.find((d) => d.country.toLowerCase() === cleanCountry.toLowerCase())?.currency || 'INR',
    languages: SEED_DESTINATIONS.find((d) => d.country.toLowerCase() === cleanCountry.toLowerCase())?.language || 'English',
    timezone: extra.timezone,
    drivingSide: extra.drivingSide,
    plugType: extra.plugType,
    visaNote: extra.visaNote,
    source: 'seed',
  };
}

export async function getWikimediaGallery(destinationName = 'Goa') {
  const clean = String(destinationName || 'Goa').trim();
  const cacheKey = `gallery:${clean.toLowerCase()}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const seed = SEED_DESTINATIONS.find(
    (d) => d.name.toLowerCase() === clean.toLowerCase() || clean.toLowerCase().includes(d.name.toLowerCase())
  );
  const fallbackImages = [
    seed?.image || DESTINATION_IMAGES.default,
    DESTINATION_IMAGES.goa,
    DESTINATION_IMAGES.jaipur,
    DESTINATION_IMAGES.kerala,
    DESTINATION_IMAGES.paris,
    DESTINATION_IMAGES.bali,
  ].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i);

  const photos = [];
  try {
    const searchData = await fetchJson(
      `https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(clean)}`
    );
    for (const item of searchData.items || []) {
      if (item.type !== 'image') continue;
      const src = item.srcset?.[item.srcset.length - 1]?.src || item.src;
      if (!src) continue;
      const url = src.startsWith('//') ? `https:${src}` : src;
      if (/\.(svg|tif|webm|ogv)$/i.test(url)) continue;
      if (/flag|map|coat_of_arms|logo|locator|commons-logo/i.test(url)) continue;
      photos.push({
        url,
        caption: item.caption?.text || `${clean} scenic view`,
        source: 'wikimedia',
      });
      if (photos.length >= 6) break;
    }
  } catch {
    // ignore and fill from curated assets
  }

  while (photos.length < 4 && fallbackImages.length > 0) {
    const nextFallback = fallbackImages[photos.length % fallbackImages.length];
    if (!photos.some((p) => p.url === nextFallback)) {
      photos.push({
        url: nextFallback,
        caption: `${clean} highlights`,
        source: 'curated',
      });
    } else {
      break;
    }
  }

  setCache(cacheKey, photos, 1000 * 60 * 60 * 12);
  return photos;
}
