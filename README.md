# TravelGenie – Generative AI-Powered Smart Travel Planning System

TravelGenie is a full-stack, mobile-first smart travel planning platform built with React (JSX), Tailwind CSS, Framer Motion, Recharts, Leaflet/OpenStreetMap, Node.js/Express, MongoDB (with automatic local JSON fallback), and Google Gemini (`gemini-2.5-flash`).

## Key Features
- **Age-Aware Group Planning**: Tracks exact counts for Adults (13–59), Children (0–12) with individual ages, and Senior Citizens (60+). Automatically adapts itinerary pacing, entry fee discounts, and hotel room-fit occupancy.
- **Signature Plane Animation System**: Custom `<PlaneTransition />` + `usePlaneNavigate()` hook animating button-to-button curved flights with contrails, cloud-sweep page transitions, hero sky animations, globe-orbit AI loading, scroll-tracking itinerary timeline, and toast flights.
- **Core Modules**:
  - **Dashboard**: Countdown to next trip, live Open-Meteo 5-day weather forecast, KPI cards, and quick actions.
  - **AI Trip Planner**: Structured day-by-day Gemini itineraries, drag-and-drop & arrow reordering, single activity replacement, PDF export, shareable links (`/share/:shareId`), and thumbs-up/down continuous learning feedback.
  - **Budget Planner**: 8-category editable budgets, actual-vs-planned expense log, Recharts Pie & Bar charts, over-budget alerts, and AI savings advisor.
  - **Hotels**: Room-fit calculation, amenity & accessibility filters, compare up to 3 hotels side-by-side, OpenStreetMap & booking links.
  - **Sightseeing & Local Places**: Interactive Leaflet maps with Geoapify/OSRM route lines, adult/child/senior entry fee breakdowns, Wikimedia photos, and Local Essentials (restaurants, cafés, markets, ATMs, hospitals, pharmacies).
  - **Translator**: 30+ languages via Gemini with text-to-speech, speech-to-text, destination phrasebooks, and saved favorites.
  - **Emergency Guide**: Country police/ambulance/fire/tourist helplines, GPS reverse geocoding, nearest hospitals & police stations, embassy info, offline card download, and SOS modal.
  - **TravelGenie Assistant**: Floating streaming Gemini chatbot with function calling (`add_activity_to_trip`, `get_budget_summary`, `navigate_to_module`).
  - **Admin Console**: Role-protected (`/admin`) analytics, user management, catalog CRUD, feedback moderation, and settings.

## Seeded Admin Account
- **Email**: `admin@travelgenie.app`
- **Password**: `Admin@TravelGenie2026`

## Environment Variables
Configure in AI Studio **Settings > Secrets** or `.env`:
- `GEMINI_API_KEY`: Required for Gemini AI itinerary, budget optimization, translation, and chat.
- `GEOAPIFY_API_KEY`: Optional free key for live Geoapify places, hotels, geocoding, and routing (falls back to Overpass API + seeded data).
- `OPENTRIPMAP_API_KEY`: Optional free key for attraction metadata (falls back to Wikimedia + seeded data).
- `MONGODB_URI`: Optional MongoDB Atlas connection string (falls back to persistent `/server/data/db.json` if unset).
- `JWT_SECRET`: Secret used to sign JWT tokens (falls back to an ephemeral runtime secret if unset).

## Local Development & Production
```bash
npm install
npm run dev       # Runs Express API (:3001) + Vite frontend (:3000) concurrently
npm run build     # Builds React app into /dist
npm start         # Serves /dist + /api from Express on PORT (3000 in Cloud Run)
```
