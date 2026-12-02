import { Router } from 'express';
import { db } from '../db/store.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { EMERGENCY_BY_COUNTRY } from '../data/seedData.js';
import { getDestinationExtraMeta } from '../data/destinationMeta.js';
import { geocodeCity, reverseGeocode, getLocalEssentials } from '../services/placesService.js';

const router = Router();

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.trackModuleHit('emergency');
    const destination = req.query.destination ? String(req.query.destination) : '';
    const lat = req.query.lat !== undefined && req.query.lat !== '' ? Number(req.query.lat) : null;
    const lng = req.query.lng !== undefined && req.query.lng !== '' ? Number(req.query.lng) : null;
    const nationality = String(req.query.nationality || req.user.nationality || 'India');

    let locationInfo;
    if (lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng)) {
      const rev = await reverseGeocode(lat, lng);
      locationInfo = { name: rev.city, country: rev.country, lat, lng, formatted: rev.formatted };
    } else {
      const geo = await geocodeCity(destination || req.user.homeCity || 'Goa');
      locationInfo = { name: geo.name, country: geo.country, lat: geo.lat, lng: geo.lng };
    }

    const countryAliases = {
      UAE: 'United Arab Emirates',
      'U.A.E.': 'United Arab Emirates',
      'United Arab Emirates': 'United Arab Emirates',
      France: 'France',
      Indonesia: 'Indonesia',
      Singapore: 'Singapore',
      Thailand: 'Thailand',
      India: 'India',
      Japan: 'Japan',
      UK: 'United Kingdom',
      'United Kingdom': 'United Kingdom',
      Britain: 'United Kingdom',
    };
    const resolvedCountry = countryAliases[locationInfo.country] || locationInfo.country;
    const countryGuide =
      EMERGENCY_BY_COUNTRY[resolvedCountry] || EMERGENCY_BY_COUNTRY.India;
    const embassy =
      countryGuide.embassies?.[nationality] ||
      countryGuide.embassies?.Default || {
        name: 'Local International Visitor Desk',
        phone: countryGuide.touristHelpline,
        address: locationInfo.name,
      };

    const [hospitals, policeStations] = await Promise.all([
      getLocalEssentials(locationInfo.name, 'hospital'),
      getLocalEssentials(locationInfo.name, 'police'),
    ]);

    const extraMeta = getDestinationExtraMeta(locationInfo.name);

    res.json({
      location: locationInfo,
      safetyRating: extraMeta.safetyRating || 8.5,
      guide: {
        country: countryGuide.country,
        police: countryGuide.police,
        ambulance: countryGuide.ambulance,
        fire: countryGuide.fire,
        touristHelpline: countryGuide.touristHelpline,
        womenHelpline: countryGuide.womenHelpline || countryGuide.police,
        safetyTips: countryGuide.safetyTips,
        commonScams: countryGuide.commonScams,
        embassy,
      },
      nearbyHospitals: hospitals.slice(0, 5),
      nearbyPolice: policeStations.slice(0, 5),
    });
  })
);

export default router;
