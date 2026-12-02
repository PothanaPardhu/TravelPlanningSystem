export const CURRENCY_SYMBOLS = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  AED: 'AED ',
  SGD: 'S$',
  THB: '฿',
  IDR: 'Rp ',
  JPY: '¥',
};

export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'THB', 'IDR', 'JPY'];

export const POPULAR_DESTINATIONS = [
  { id: 'goa', name: 'Goa', country: 'India', lat: 15.2993, lng: 74.124, vibe: 'Beach', image: '/src/assets/images/dest_goa_coast_1796220763026.jpg', tag: 'Beaches · Heritage', rating: 4.8, idealDays: '4–5d' },
  { id: 'jaipur', name: 'Jaipur', country: 'India', lat: 26.9124, lng: 75.7873, vibe: 'Cultural', image: '/src/assets/images/dest_jaipur_palace_1796220763197.jpg', tag: 'Palaces · Culture', rating: 4.8, idealDays: '3–4d' },
  { id: 'kerala', name: 'Kerala', country: 'India', lat: 9.4981, lng: 76.3388, vibe: 'Relaxed', image: '/src/assets/images/dest_kerala_backwaters_1796220763852.jpg', tag: 'Backwaters · Nature', rating: 4.9, idealDays: '5–6d' },
  { id: 'paris', name: 'Paris', country: 'France', lat: 48.8566, lng: 2.3522, vibe: 'Romantic', image: '/src/assets/images/dest_paris_boulevard_1796220764503.jpg', tag: 'Art · Landmarks', rating: 4.9, idealDays: '4–5d' },
  { id: 'bali', name: 'Bali', country: 'Indonesia', lat: -8.4095, lng: 115.1889, vibe: 'Spiritual', image: '/src/assets/images/dest_bali_temple_1796220764567.jpg', tag: 'Temples · Terraces', rating: 4.8, idealDays: '5–6d' },
  { id: 'hyderabad', name: 'Hyderabad', country: 'India', lat: 17.385, lng: 78.4867, vibe: 'Foodie', image: '/src/assets/images/hero_travel_horizon_1796220762537.jpg', tag: 'Monuments · Cuisine', rating: 4.7, idealDays: '3d' },
  { id: 'manali', name: 'Manali', country: 'India', lat: 32.2432, lng: 77.1892, vibe: 'Adventurous', image: '/src/assets/images/hero_travel_horizon_1796220762537.jpg', tag: 'Himalayas · Alpine', rating: 4.7, idealDays: '4–5d' },
  { id: 'delhi', name: 'Delhi', country: 'India', lat: 28.6139, lng: 77.209, vibe: 'Cultural', image: '/src/assets/images/dest_jaipur_palace_1796220763197.jpg', tag: 'History · Markets', rating: 4.7, idealDays: '3d' },
  { id: 'mumbai', name: 'Mumbai', country: 'India', lat: 19.076, lng: 72.8777, vibe: 'Foodie', image: '/src/assets/images/dest_goa_coast_1796220763026.jpg', tag: 'Coast · Heritage', rating: 4.7, idealDays: '3d' },
  { id: 'bangalore', name: 'Bangalore', country: 'India', lat: 12.9716, lng: 77.5946, vibe: 'Family', image: '/src/assets/images/dest_kerala_backwaters_1796220763852.jpg', tag: 'Gardens · Food', rating: 4.6, idealDays: '2–3d' },
  { id: 'udaipur', name: 'Udaipur', country: 'India', lat: 24.5854, lng: 73.7125, vibe: 'Romantic', image: '/src/assets/images/dest_jaipur_palace_1796220763197.jpg', tag: 'Lakes · Palaces', rating: 4.9, idealDays: '3d' },
  { id: 'varanasi', name: 'Varanasi', country: 'India', lat: 25.3176, lng: 82.9739, vibe: 'Spiritual', image: '/src/assets/images/hero_travel_horizon_1796220762537.jpg', tag: 'Ghats · Heritage', rating: 4.8, idealDays: '3d' },
  { id: 'dubai', name: 'Dubai', country: 'UAE', lat: 25.2048, lng: 55.2708, vibe: 'Family', image: '/src/assets/images/hero_travel_horizon_1796220762537.jpg', tag: 'Skyline · Desert', rating: 4.8, idealDays: '4–5d' },
  { id: 'singapore', name: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198, vibe: 'Family', image: '/src/assets/images/dest_bali_temple_1796220764567.jpg', tag: 'Gardens · Family', rating: 4.9, idealDays: '3–4d' },
  { id: 'thailand', name: 'Thailand', country: 'Thailand', lat: 13.7563, lng: 100.5018, vibe: 'Foodie', image: '/src/assets/images/dest_bali_temple_1796220764567.jpg', tag: 'Temples · Islands', rating: 4.7, idealDays: '5d' },
  { id: 'tokyo', name: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503, vibe: 'Cultural', image: '/src/assets/images/hero_travel_horizon_1796220762537.jpg', tag: 'Shrines · Culinary', rating: 4.9, idealDays: '5–7d' },
  { id: 'london', name: 'London', country: 'United Kingdom', lat: 51.5072, lng: -0.1276, vibe: 'Cultural', image: '/src/assets/images/dest_paris_boulevard_1796220764503.jpg', tag: 'Museums · Thames', rating: 4.8, idealDays: '4–5d' },
];

export function resolveDestinationImage(name) {
  const clean = String(name || '').toLowerCase();
  const match = POPULAR_DESTINATIONS.find((d) => clean.includes(d.name.toLowerCase()));
  return match?.image || '/src/assets/images/hero_travel_horizon_1796220762537.jpg';
}

export function formatMoney(amount, currency = 'INR') {
  const val = Math.round(Number(amount || 0));
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  const sym = CURRENCY_SYMBOLS[currency] || `${currency} `;
  return `${sym}${val.toLocaleString(locale)}`;
}

export function formatDateShort(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function computeDaysBetween(startDate, endDate) {
  const s = new Date(startDate);
  const e = new Date(endDate);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

export function computeRoomFitClient({ adults = 2, children = 0, seniors = 0 }) {
  const actualAdults = Math.max(0, Number(adults));
  const actualSeniors = Math.max(0, Number(seniors));
  const adultEquiv = Math.max(1, actualAdults + actualSeniors);
  const kids = Math.max(0, Number(children));
  const baseRooms = Math.ceil(adultEquiv / 2);
  const remainingKids = Math.max(0, kids - baseRooms);
  const extraBeds = remainingKids > 0 ? Math.min(baseRooms, remainingKids) : 0;
  const extraRooms = Math.max(0, Math.ceil((remainingKids - extraBeds) / 2));
  const roomsNeeded = Math.max(1, baseRooms + extraRooms);
  return {
    roomsNeeded,
    extraBeds,
    totalGuests: actualAdults + actualSeniors + kids,
    summary:
      extraBeds > 0
        ? `${roomsNeeded} room${roomsNeeded > 1 ? 's' : ''} + ${extraBeds} extra bed${extraBeds > 1 ? 's' : ''}`
        : `${roomsNeeded} room${roomsNeeded > 1 ? 's' : ''}`,
  };
}
