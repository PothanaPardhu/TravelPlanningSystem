import { env } from '../config/env.js';
import { getCache, setCache } from './cache.js';
import { SEED_DESTINATIONS, DESTINATION_IMAGES } from '../data/seedData.js';
import { getDestinationExtraMeta } from '../data/destinationMeta.js';
import { getCountryQuickFacts, getWikimediaGallery, haversineKm } from './externalFreeApis.js';
import { convertFromINR } from '../utils/pricing.js';

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function geocodeCity(city) {
  const clean = String(city || '').trim();
  if (!clean) return null;
  const cacheKey = `geo:${clean.toLowerCase()}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const seeded = SEED_DESTINATIONS.find(
    (d) => d.name.toLowerCase() === clean.toLowerCase() || clean.toLowerCase().includes(d.name.toLowerCase())
  );
  if (seeded) {
    const info = {
      name: seeded.name,
      country: seeded.country,
      lat: seeded.lat,
      lng: seeded.lng,
      currency: seeded.currency,
      languageCode: seeded.languageCode,
      source: 'seed',
    };
    setCache(cacheKey, info, 1000 * 60 * 60 * 24);
    return info;
  }

  if (env.GEOAPIFY_API_KEY) {
    try {
      const url = `https://api.geoapify.com/v1/geocode/search?text=${encodeURIComponent(clean)}&limit=1&apiKey=${env.GEOAPIFY_API_KEY}`;
      const data = await fetchJsonWithTimeout(url);
      const feat = data.features?.[0];
      if (feat) {
        const info = {
          name: feat.properties.city || feat.properties.name || clean,
          country: feat.properties.country || 'International',
          lat: feat.properties.lat,
          lng: feat.properties.lon,
          currency: 'USD',
          languageCode: 'en',
          source: 'geoapify',
        };
        setCache(cacheKey, info, 1000 * 60 * 60 * 24);
        return info;
      }
    } catch {
      // fall through to Nominatim
    }
  }

  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(clean)}`;
    const data = await fetchJsonWithTimeout(nomUrl, {
      headers: { 'User-Agent': 'TravelGenie/1.0 (contact@travelgenie.app)' },
    });
    if (data?.[0]) {
      const info = {
        name: clean,
        country: data[0].display_name?.split(',').pop()?.trim() || 'Global',
        lat: Number(data[0].lat),
        lng: Number(data[0].lon),
        currency: 'USD',
        languageCode: 'en',
        source: 'nominatim',
      };
      setCache(cacheKey, info, 1000 * 60 * 60 * 24);
      return info;
    }
  } catch {
    // ignore
  }

  return {
    name: clean,
    country: 'India',
    lat: 20.5937,
    lng: 78.9629,
    currency: 'INR',
    languageCode: 'en',
    source: 'default',
  };
}

export async function reverseGeocode(lat, lng) {
  const cacheKey = `rev:${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  if (env.GEOAPIFY_API_KEY) {
    try {
      const url = `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&apiKey=${env.GEOAPIFY_API_KEY}`;
      const data = await fetchJsonWithTimeout(url);
      const p = data.features?.[0]?.properties;
      if (p) {
        const res = {
          city: p.city || p.town || p.state || 'Current Location',
          country: p.country || 'India',
          formatted: p.formatted || `${lat}, ${lng}`,
        };
        setCache(cacheKey, res, 1000 * 60 * 60);
        return res;
      }
    } catch {
      // fall through
    }
  }

  try {
    const nom = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      { headers: { 'User-Agent': 'TravelGenie/1.0' } }
    );
    const res = {
      city: nom.address?.city || nom.address?.town || nom.address?.state || 'Current Area',
      country: nom.address?.country || 'India',
      formatted: nom.display_name || `${lat}, ${lng}`,
    };
    setCache(cacheKey, res, 1000 * 60 * 60);
    return res;
  } catch {
    return { city: 'Current Location', country: 'India', formatted: `${lat}, ${lng}` };
  }
}

export async function fetchWikipediaImage(title) {
  const cacheKey = `wiki:${title.toLowerCase()}`;
  const cached = getCache(cacheKey);
  if (cached !== null) return cached;

  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const data = await fetchJsonWithTimeout(url, {
      headers: { 'User-Agent': 'TravelGenie/1.0' },
    }, 3500);
    const img = data?.thumbnail?.source || '';
    const extract = data?.extract || '';
    const out = { image: img, extract };
    setCache(cacheKey, out, 1000 * 60 * 60 * 24);
    return out;
  } catch {
    setCache(cacheKey, { image: '', extract: '' }, 1000 * 60 * 30);
    return { image: '', extract: '' };
  }
}

async function fetchOverpassPlaces(lat, lng, osmTagFilter, categoryLabel, limit = 8) {
  const cacheKey = `overpass:${lat.toFixed(2)},${lng.toFixed(2)}:${categoryLabel}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const query = `[out:json][timeout:8];(node[${osmTagFilter}](around:6000,${lat},${lng});way[${osmTagFilter}](around:6000,${lat},${lng}););out center ${limit};`;
  try {
    const data = await fetchJsonWithTimeout('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `data=${encodeURIComponent(query)}`,
    }, 6500);

    const items = (data.elements || [])
      .filter((el) => el.tags?.name)
      .slice(0, limit)
      .map((el, idx) => ({
        id: `osm-${el.id || idx}`,
        name: el.tags.name,
        category: categoryLabel,
        lat: el.lat || el.center?.lat || lat,
        lng: el.lon || el.center?.lon || lng,
        address: el.tags['addr:street'] || el.tags['addr:full'] || 'Near city center',
        phone: el.tags.phone || el.tags['contact:phone'] || '',
        openingHours: el.tags.opening_hours || '09:00 – 21:00',
        wheelchairAccessible: el.tags.wheelchair === 'yes',
        source: 'overpass',
      }));
    setCache(cacheKey, items, 1000 * 60 * 60);
    return items;
  } catch {
    return [];
  }
}

export async function getWeatherSnapshot(destination) {
  const geo = await geocodeCity(destination);
  if (!geo) return null;
  const cacheKey = `weather7:${geo.lat.toFixed(2)},${geo.lng.toFixed(2)}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lng}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&timezone=auto&forecast_days=7`;
    const data = await fetchJsonWithTimeout(url, {}, 5000);
    const weatherCodeMap = {
      0: 'Clear sky',
      1: 'Mainly clear',
      2: 'Partly cloudy',
      3: 'Overcast',
      45: 'Foggy',
      51: 'Light drizzle',
      53: 'Drizzle',
      55: 'Dense drizzle',
      61: 'Light rain',
      63: 'Moderate rain',
      65: 'Heavy rain',
      80: 'Rain showers',
      81: 'Heavy showers',
      95: 'Thunderstorm',
    };
    const currentCode = data.current?.weather_code ?? 1;
    const result = {
      city: geo.name,
      country: geo.country,
      lat: geo.lat,
      lng: geo.lng,
      temperatureC: Math.round(data.current?.temperature_2m ?? 26),
      humidity: data.current?.relative_humidity_2m ?? 60,
      windKmh: Math.round(data.current?.wind_speed_10m ?? 10),
      condition: weatherCodeMap[currentCode] || 'Pleasant',
      daily: (data.daily?.time || []).map((t, idx) => {
        const wCode = data.daily.weather_code?.[idx] ?? 1;
        const precipProb = data.daily.precipitation_probability_max?.[idx] ?? 10;
        const rainFlag = wCode >= 51 || precipProb >= 45;
        return {
          date: t,
          maxC: Math.round(data.daily.temperature_2m_max[idx]),
          minC: Math.round(data.daily.temperature_2m_min[idx]),
          weatherCode: wCode,
          precipProb,
          rainFlag,
          condition: weatherCodeMap[wCode] || (rainFlag ? 'Rain likely' : 'Clear'),
        };
      }),
    };
    setCache(cacheKey, result, 1000 * 60 * 30);
    return result;
  } catch {
    const today = new Date();
    const daily = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today.getTime() + i * 86400000);
      return {
        date: d.toISOString().slice(0, 10),
        maxC: 28 + (i % 3),
        minC: 20 + (i % 2),
        weatherCode: i === 2 ? 61 : 1,
        precipProb: i === 2 ? 60 : 12,
        rainFlag: i === 2,
        condition: i === 2 ? 'Light rain' : 'Mainly clear',
      };
    });
    return {
      city: geo.name,
      country: geo.country,
      lat: geo.lat,
      lng: geo.lng,
      temperatureC: 27,
      humidity: 58,
      windKmh: 11,
      condition: 'Pleasant skies',
      daily,
    };
  }
}

export async function getSightseeingPlaces(destination, catalogAttractions = []) {
  const clean = String(destination || 'Jaipur').trim();
  const cacheKey = `places:${clean.toLowerCase()}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const geo = await geocodeCity(clean);
  const seededDest = SEED_DESTINATIONS.find(
    (d) => d.name.toLowerCase() === clean.toLowerCase() || clean.toLowerCase().includes(d.name.toLowerCase())
  );

  // Merge seeded + admin catalog items for this destination
  const baseAttractions = (
    catalogAttractions.length > 0
      ? catalogAttractions.filter((a) => a.destination?.toLowerCase() === clean.toLowerCase())
      : []
  );
  const combinedSeed = [
    ...baseAttractions,
    ...(seededDest?.attractions || []),
  ];
  const dedupedSeed = [];
  const seenNames = new Set();
  const seenIds = new Set();
  for (const item of combinedSeed) {
    const keyName = String(item.name || '').trim().toLowerCase();
    const keyId = item.id ? String(item.id) : null;
    if (!keyName || seenNames.has(keyName) || (keyId && seenIds.has(keyId))) continue;
    seenNames.add(keyName);
    if (keyId) seenIds.add(keyId);
    dedupedSeed.push({
      ...item,
      image: item.image || seededDest?.image || DESTINATION_IMAGES.default,
      source: 'curated',
    });
  }

  let livePlaces = [];
  if (env.GEOAPIFY_API_KEY && geo) {
    try {
      const url = `https://api.geoapify.com/v2/places?categories=tourism.sights,tourism.attraction,heritage,entertainment.museum,leisure.park&filter=circle:${geo.lng},${geo.lat},12000&limit=12&apiKey=${env.GEOAPIFY_API_KEY}`;
      const data = await fetchJsonWithTimeout(url);
      for (let idx = 0; idx < (data.features || []).length; idx += 1) {
        const f = data.features[idx];
        const name = f.properties?.name;
        const keyName = String(name || '').trim().toLowerCase();
        const id = `geoapify-${f.properties.place_id || idx}`;
        if (!name || seenNames.has(keyName) || seenIds.has(id)) continue;
        seenNames.add(keyName);
        seenIds.add(id);
        livePlaces.push({
          id,
          name,
          category: f.properties.categories?.some((c) => c.includes('park'))
            ? 'parks'
            : f.properties.categories?.some((c) => c.includes('religion'))
            ? 'temples'
            : 'landmarks',
          lat: f.properties.lat,
          lng: f.properties.lon,
          description: f.properties.formatted || `Popular landmark in ${geo.name}.`,
          openingHours: f.properties.opening_hours || '09:00 – 18:00',
          entryFee: { adult: 0, child: 0, senior: 0, childFreeUnderAge: 12, currency: geo.currency || 'INR' },
          bestTime: 'Morning or late afternoon',
          duration: '1.5 hrs',
          rating: 4.5,
          kidFriendly: true,
          seniorFriendly: true,
          wheelchairAccessible: Boolean(f.properties.facilities?.wheelchair),
          image: seededDest?.image || DESTINATION_IMAGES.default,
          source: 'geoapify',
        });
      }
    } catch {
      // fall through
    }
  }

  if (env.OPENTRIPMAP_API_KEY && geo && livePlaces.length < 4) {
    try {
      const otmUrl = `https://api.opentripmap.com/0.1/en/places/radius?radius=10000&lon=${geo.lng}&lat=${geo.lat}&rate=2&limit=8&apikey=${env.OPENTRIPMAP_API_KEY}`;
      const otmData = await fetchJsonWithTimeout(otmUrl);
      const feats = otmData.features || [];
      for (const f of feats) {
        const name = f.properties?.name;
        if (name && !seenNames.has(name.toLowerCase())) {
          seenNames.add(name.toLowerCase());
          livePlaces.push({
            id: `otm-${f.id || name}`,
            name,
            category: 'landmarks',
            lat: f.geometry?.coordinates?.[1] || geo.lat,
            lng: f.geometry?.coordinates?.[0] || geo.lng,
            description: `Recommended attraction in ${geo.name} (${f.properties.kinds?.replace(/,/g, ', ') || 'landmark'}).`,
            openingHours: '09:00 – 18:00',
            entryFee: { adult: 0, child: 0, senior: 0, childFreeUnderAge: 12, currency: geo.currency || 'INR' },
            bestTime: 'Morning',
            duration: '1.5 hrs',
            rating: 4.4,
            kidFriendly: true,
            seniorFriendly: true,
            wheelchairAccessible: false,
            image: seededDest?.image || DESTINATION_IMAGES.default,
            source: 'opentripmap',
          });
        }
      }
    } catch {
      // ignore
    }
  }

  // Enrich top 4 places with Wikimedia photo if they don't have a specific photo yet
  const merged = [...dedupedSeed, ...livePlaces].slice(0, 14);
  await Promise.all(
    merged.slice(0, 5).map(async (place) => {
      const wiki = await fetchWikipediaImage(`${place.name}`);
      if (wiki?.image) {
        place.image = wiki.image;
      }
      if (wiki?.extract && place.source !== 'curated') {
        place.description = wiki.extract.slice(0, 200);
      }
    })
  );

  // If still empty (unknown city without keys), fall back to Overpass
  if (merged.length === 0 && geo) {
    const osmSights = await fetchOverpassPlaces(geo.lat, geo.lng, '"tourism"="attraction"', 'landmarks', 8);
    osmSights.forEach((p) => {
      merged.push({
        ...p,
        description: `Notable point of interest in ${geo.name}.`,
        entryFee: { adult: 0, child: 0, senior: 0, childFreeUnderAge: 12, currency: geo.currency || 'INR' },
        bestTime: 'Morning',
        duration: '1.5 hrs',
        rating: 4.4,
        kidFriendly: true,
        seniorFriendly: true,
        image: DESTINATION_IMAGES.default,
      });
    });
  }

  const out = { geo, places: merged };
  setCache(cacheKey, out, 1000 * 60 * 30);
  return out;
}

function attachDistanceInfo(items, baseLat, baseLng) {
  return items.map((item) => {
    const distKm = haversineKm(baseLat, baseLng, Number(item.lat || baseLat), Number(item.lng || baseLng));
    const walkingMins = Math.max(2, Math.round((distKm / 4.5) * 60));
    return {
      ...item,
      distanceKm: distKm,
      walkingMins,
    };
  });
}

export async function getLocalEssentials(destination, type = 'restaurant', wheelchairOnly = false) {
  const geo = await geocodeCity(destination);
  if (!geo) return [];
  const cacheKey = `local:${geo.name.toLowerCase()}:${type}:${wheelchairOnly ? 'wc' : 'all'}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const geoapifyCatMap = {
    restaurant: 'catering.restaurant',
    food: 'catering.restaurant,catering.fast_food',
    cafe: 'catering.cafe',
    market: 'commercial.marketplace,commercial.supermarket',
    atm: 'service.financial.atm',
    hospital: 'healthcare.hospital',
    pharmacy: 'healthcare.pharmacy',
    police: 'service.police',
    fuel: 'service.vehicle.fuel',
    washrooms: 'amenity.toilet',
  };

  if (env.GEOAPIFY_API_KEY) {
    try {
      const cat = geoapifyCatMap[type] || 'catering.restaurant';
      const url = `https://api.geoapify.com/v2/places?categories=${cat}&filter=circle:${geo.lng},${geo.lat},8000&limit=12&apiKey=${env.GEOAPIFY_API_KEY}`;
      const data = await fetchJsonWithTimeout(url);
      const seenLocal = new Set();
      const items = [];
      (data.features || []).forEach((f, idx) => {
        const name = f.properties?.name || (type === 'washrooms' ? `Public Washroom #${idx + 1}` : '');
        if (!name) return;
        const nameKey = name.trim().toLowerCase();
        if (seenLocal.has(nameKey)) return;
        seenLocal.add(nameKey);
        const accessible = Boolean(f.properties.facilities?.wheelchair);
        if (wheelchairOnly && !accessible) return;
        items.push({
          id: `loc-${type}-${f.properties.place_id || idx}`,
          name,
          category: type,
          lat: f.properties.lat,
          lng: f.properties.lon,
          address: f.properties.address_line2 || f.properties.formatted || `${geo.name}`,
          phone: f.properties.datasource?.raw?.phone || '',
          openingHours: f.properties.opening_hours || '09:00 – 22:00',
          wheelchairAccessible: accessible,
          source: 'geoapify',
        });
      });
      if (items.length > 0) {
        const withDist = attachDistanceInfo(items, geo.lat, geo.lng);
        setCache(cacheKey, withDist, 1000 * 60 * 30);
        return withDist;
      }
    } catch {
      // fall through to Overpass
    }
  }

  const osmTagMap = {
    restaurant: '"amenity"="restaurant"',
    food: '"amenity"="restaurant"',
    cafe: '"amenity"="cafe"',
    market: '"shop"="supermarket"',
    atm: '"amenity"="atm"',
    hospital: '"amenity"="hospital"',
    pharmacy: '"amenity"="pharmacy"',
    police: '"amenity"="police"',
    fuel: '"amenity"="fuel"',
    washrooms: '"amenity"="toilets"',
  };

  const osmItems = await fetchOverpassPlaces(
    geo.lat,
    geo.lng,
    osmTagMap[type] || '"amenity"="restaurant"',
    type,
    10
  );
  const filteredOsm = wheelchairOnly ? osmItems.filter((x) => x.wheelchairAccessible) : osmItems;
  if (filteredOsm.length > 0) {
    const withDist = attachDistanceInfo(filteredOsm, geo.lat, geo.lng);
    setCache(cacheKey, withDist, 1000 * 60 * 30);
    return withDist;
  }

  const fallbackNames = {
    restaurant: [`${geo.name} Heritage Kitchen`, `Spice Route Family Dining`, `Garden Courtyard Bistro`],
    food: [`${geo.name} Street Food Square`, `Regional Thali House`, `Family Kitchen & Chaat`],
    cafe: [`Roastery & Bakery ${geo.name}`, `Terrace Tea House`, `Morning Brew Café`],
    market: [`${geo.name} Central Bazaar`, `Artisan Craft Emporium`, `Fresh Produce Market`],
    atm: [`State Bank ATM - Central Square`, `HDFC 24h ATM`, `City Center Cash Point`],
    hospital: [`${geo.name} City General Hospital`, `Apollo / Care Emergency Center`, `St. Mary Medical Clinic`],
    pharmacy: [`MedPlus 24x7 Pharmacy`, `Apollo Pharmacy Central`, `Wellness Chemist`],
    police: [`${geo.name} Central Police Station`, `Tourist Assistance Police Post`],
    fuel: [`IndianOil / City Fuel Station`, `Shell Highway Fuel & EV Hub`, `Central Petrol & CNG Station`],
    washrooms: [`${geo.name} Tourist Plaza Clean Washroom`, `Heritage Park Accessible Restroom`, `Central Metro Restroom`],
  };

  const items = attachDistanceInfo(
    (fallbackNames[type] || fallbackNames.restaurant).map((name, i) => ({
      id: `seed-loc-${type}-${i}`,
      name,
      category: type,
      lat: geo.lat + (i - 1) * 0.011,
      lng: geo.lng + (i - 1) * 0.013,
      address: `Central District, ${geo.name}`,
      phone: type === 'hospital' ? '108' : type === 'police' ? '112' : '',
      openingHours: ['hospital', 'police', 'atm', 'fuel', 'washrooms'].includes(type)
        ? 'Open 24 hours'
        : '08:30 – 22:00',
      wheelchairAccessible: true,
      source: 'seed',
    })),
    geo.lat,
    geo.lng
  );
  setCache(cacheKey, items, 1000 * 60 * 30);
  return items;
}

export async function getDestinationDetail(destinationName, catalogDestinations = []) {
  const clean = String(destinationName || 'Goa').trim();
  const geo = await geocodeCity(clean);
  const seeded =
    catalogDestinations.find((d) => d.name?.toLowerCase() === clean.toLowerCase() || d.id === clean.toLowerCase()) ||
    SEED_DESTINATIONS.find((d) => d.name.toLowerCase() === clean.toLowerCase() || d.id === clean.toLowerCase()) ||
    SEED_DESTINATIONS.find((d) => clean.toLowerCase().includes(d.name.toLowerCase()));

  const resolvedName = seeded?.name || geo?.name || clean;
  const resolvedCountry = seeded?.country || geo?.country || 'India';
  const extra = getDestinationExtraMeta(resolvedName);

  const [weather, countryFacts, gallery, sightseeing] = await Promise.all([
    getWeatherSnapshot(resolvedName),
    getCountryQuickFacts(resolvedCountry, resolvedName),
    getWikimediaGallery(resolvedName),
    getSightseeingPlaces(resolvedName),
  ]);

  return {
    id: seeded?.id || resolvedName.toLowerCase().replace(/\s+/g, '-'),
    name: resolvedName,
    country: resolvedCountry,
    lat: seeded?.lat || geo?.lat || 20.5937,
    lng: seeded?.lng || geo?.lng || 78.9629,
    currency: seeded?.currency || geo?.currency || 'INR',
    language: seeded?.language || countryFacts.languages || 'English',
    bestTime: seeded?.bestTime || 'October – March',
    summary: seeded?.summary || `${resolvedName} offers vibrant cultural landmarks, regional cuisine, and memorable local neighborhoods.`,
    image: seeded?.image || gallery?.[0]?.url || DESTINATION_IMAGES.default,
    avgDailyCostINR: extra.avgDailyCostINR,
    idealDays: extra.idealDays,
    rating: extra.rating,
    safetyRating: extra.safetyRating,
    monthlyClimate: extra.monthlyClimate,
    localGems: extra.localGems,
    countryFacts,
    gallery,
    weather,
    highlights: (sightseeing?.places || seeded?.attractions || []).slice(0, 6),
  };
}

export async function getHotelsForDestination({ destination, currency = 'INR', catalogHotels = [] }) {
  const clean = String(destination || 'Goa').trim();
  const geo = await geocodeCity(clean);
  const seededDest = SEED_DESTINATIONS.find(
    (d) => d.name.toLowerCase() === clean.toLowerCase() || clean.toLowerCase().includes(d.name.toLowerCase())
  );

  const adminHotels = catalogHotels.filter((h) => h.destination?.toLowerCase() === clean.toLowerCase());
  const rawHotels = [...adminHotels, ...(seededDest?.hotels || [])];
  const seenHotelIds = new Set();
  const seenHotelNames = new Set();
  const baseHotels = [];

  for (const h of rawHotels) {
    const idKey = h.id ? String(h.id) : null;
    const nameKey = String(h.name || '').trim().toLowerCase();
    if (!nameKey || seenHotelNames.has(nameKey) || (idKey && seenHotelIds.has(idKey))) {
      continue;
    }
    if (idKey) seenHotelIds.add(idKey);
    seenHotelNames.add(nameKey);
    const baseInr = h.currency === 'INR' ? h.pricePerNight : h.pricePerNight * 85;
    baseHotels.push({
      ...h,
      pricePerNight: h.currency === currency ? h.pricePerNight : convertFromINR(baseInr, currency),
      currency,
      image: h.image || seededDest?.image || DESTINATION_IMAGES.default,
      lat: h.lat || (geo ? geo.lat + 0.01 : 20),
      lng: h.lng || (geo ? geo.lng + 0.01 : 78),
      priceLabel: 'Estimated rate',
      source: 'curated',
    });
  }

  if (env.GEOAPIFY_API_KEY && geo) {
    try {
      const url = `https://api.geoapify.com/v2/places?categories=accommodation.hotel,accommodation.resort&filter=circle:${geo.lng},${geo.lat},12000&limit=8&apiKey=${env.GEOAPIFY_API_KEY}`;
      const data = await fetchJsonWithTimeout(url);
      (data.features || []).forEach((f, idx) => {
        const name = f.properties?.name;
        const id = `geo-h-${f.properties.place_id || idx}`;
        if (name && !seenHotelNames.has(name.toLowerCase()) && !seenHotelIds.has(id)) {
          seenHotelNames.add(name.toLowerCase());
          seenHotelIds.add(id);
          const estInr = 3500 + (idx % 4) * 2800;
          baseHotels.push({
            id,
            name,
            pricePerNight: convertFromINR(estInr, currency),
            currency,
            rating: Number((4.1 + (idx % 7) * 0.1).toFixed(1)),
            distanceKm: Number((0.8 + idx * 0.7).toFixed(1)),
            familyFriendly: true,
            seniorFriendly: idx % 2 === 0,
            breakfastIncluded: idx % 2 === 0,
            liftAccess: idx % 2 === 0,
            groundFloor: idx % 3 === 0,
            amenities: ['Wi-Fi', 'AC Rooms', idx % 2 === 0 ? 'Elevator' : 'Garden', '24h Reception'],
            image: seededDest?.image || DESTINATION_IMAGES.default,
            lat: f.properties.lat,
            lng: f.properties.lon,
            priceLabel: 'AI/Seed estimate',
            source: 'geoapify',
          });
        }
      });
    } catch {
      // keep curated
    }
  }

  return { geo, hotels: baseHotels };
}

export async function getRouteBetweenStops(waypoints = []) {
  if (!Array.isArray(waypoints) || waypoints.length < 2) {
    return { distanceKm: 0, durationMins: 0, coordinates: [] };
  }
  const key = `route:${waypoints.map((w) => `${w.lat.toFixed(3)},${w.lng.toFixed(3)}`).join('|')}`;
  const cached = getCache(key);
  if (cached) return cached;

  if (env.GEOAPIFY_API_KEY) {
    try {
      const wpStr = waypoints.map((w) => `${w.lat},${w.lng}`).join('|');
      const url = `https://api.geoapify.com/v1/routing?waypoints=${encodeURIComponent(wpStr)}&mode=drive&apiKey=${env.GEOAPIFY_API_KEY}`;
      const data = await fetchJsonWithTimeout(url);
      const feat = data.features?.[0];
      if (feat) {
        const coords = [];
        const rawCoords = feat.geometry?.coordinates || [];
        rawCoords.forEach((leg) => {
          if (Array.isArray(leg[0])) {
            leg.forEach((pt) => coords.push([pt[1], pt[0]]));
          } else {
            coords.push([leg[1], leg[0]]);
          }
        });
        const out = {
          distanceKm: Number(((feat.properties?.distance || 0) / 1000).toFixed(1)),
          durationMins: Math.round((feat.properties?.time || 0) / 60),
          coordinates: coords,
          source: 'geoapify',
        };
        setCache(key, out, 1000 * 60 * 60);
        return out;
      }
    } catch {
      // fallback to OSRM
    }
  }

  try {
    const osrmCoords = waypoints.map((w) => `${w.lng},${w.lat}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${osrmCoords}?overview=full&geometries=geojson`;
    const data = await fetchJsonWithTimeout(url);
    const route = data.routes?.[0];
    if (route) {
      const out = {
        distanceKm: Number((route.distance / 1000).toFixed(1)),
        durationMins: Math.round(route.duration / 60),
        coordinates: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
        source: 'osrm',
      };
      setCache(key, out, 1000 * 60 * 60);
      return out;
    }
  } catch {
    // fallback straight polyline
  }

  return {
    distanceKm: Number((waypoints.length * 3.2).toFixed(1)),
    durationMins: waypoints.length * 14,
    coordinates: waypoints.map((w) => [w.lat, w.lng]),
    source: 'fallback',
  };
}
