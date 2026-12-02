import { useEffect, useRef } from 'react';
import L from 'leaflet';

export function DayRouteMap({ activities = [], destination = 'Trip' }) {
  const mapElRef = useRef(null);
  const mapInstRef = useRef(null);

  useEffect(() => {
    const container = mapElRef.current;
    if (!container) return;

    const validStops = (activities || [])
      .map((act, idx) => ({
        ...act,
        idx: idx + 1,
        lat: Number(act.lat),
        lng: Number(act.lng),
      }))
      .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));

    if (validStops.length === 0) return;

    if (mapInstRef.current) {
      mapInstRef.current.remove();
      mapInstRef.current = null;
    }

    const map = L.map(container, {
      center: [validStops[0].lat, validStops[0].lng],
      zoom: 13,
      scrollWheelZoom: false,
      attributionControl: false,
    });
    mapInstRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
    }).addTo(map);

    const latLngs = validStops.map((s) => [s.lat, s.lng]);

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#0284c7',
        weight: 3.5,
        opacity: 0.85,
        dashArray: '8 8',
      }).addTo(map);
    }

    validStops.forEach((s) => {
      const markerIcon = L.divIcon({
        className: 'tg-numbered-pin',
        html: `<div style="width:26px;height:26px;border-radius:9999px;background:#0284c7;color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35)">${s.idx}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      L.marker([s.lat, s.lng], { icon: markerIcon })
        .addTo(map)
        .bindPopup(`<strong>${s.idx}. ${s.name}</strong><br/><span style="font-size:11px">${s.time || s.slot} · ${s.duration || ''}</span>`);
    });

    if (latLngs.length > 1) {
      map.fitBounds(L.latLngBounds(latLngs), { padding: [28, 28] });
    }

    return () => {
      if (mapInstRef.current) {
        mapInstRef.current.remove();
        mapInstRef.current = null;
      }
    };
  }, [activities, destination]);

  const hasCoords = (activities || []).some(
    (a) => Number.isFinite(Number(a.lat)) && Number.isFinite(Number(a.lng))
  );
  if (!hasCoords) return null;

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 h-52 w-full relative">
      <div ref={mapElRef} className="w-full h-full" />
    </div>
  );
}
