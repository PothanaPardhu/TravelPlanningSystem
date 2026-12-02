import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlaneFlightOverlay } from '../components/PlaneTransition.jsx';
import { playFlightChime } from '../utils/sound.js';

const PlaneTransitionContext = createContext({
  planeNavigate: () => {},
});

function findVisibleTarget(cleanKey) {
  if (!cleanKey) return null;
  const targets = document.querySelectorAll(`[data-plane-target="${cleanKey}"]`);
  for (const el of targets) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  // Only attempt raw selector lookup if cleanKey is not a route path (e.g. "/planner")
  if (!String(cleanKey).startsWith('/')) {
    try {
      const fallback = document.querySelector(cleanKey);
      if (fallback) {
        const r = fallback.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return fallback;
      }
    } catch {
      return null;
    }
  }
  return null;
}

export function PlaneTransitionProvider({ children }) {
  const navigate = useNavigate();
  const [flight, setFlight] = useState(null);
  const [cloudsActive, setCloudsActive] = useState(false);
  const timersRef = useRef([]);

  const clearPendingTimers = useCallback(() => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearPendingTimers();
  }, [clearPendingTimers]);

  const planeNavigate = useCallback(
    (to, eventOrElement = null, targetKeyOrSelector = null) => {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reducedMotion) {
        navigate(to);
        return;
      }

      clearPendingTimers();

      // Resolve source coordinates
      let sourceEl = null;
      if (eventOrElement?.currentTarget) {
        sourceEl = eventOrElement.currentTarget;
      } else if (eventOrElement instanceof Element) {
        sourceEl = eventOrElement;
      } else if (typeof eventOrElement === 'string' && !eventOrElement.startsWith('/')) {
        try {
          sourceEl = document.querySelector(eventOrElement);
        } catch {
          sourceEl = null;
        }
      }

      // Resolve visible destination element coordinates
      const cleanKey = targetKeyOrSelector || to;
      const targetEl = findVisibleTarget(cleanKey);

      const sRect = sourceEl ? sourceEl.getBoundingClientRect() : null;
      const tRect = targetEl ? targetEl.getBoundingClientRect() : null;

      if (!sRect || !tRect || sRect.width <= 0 || tRect.width <= 0) {
        setCloudsActive(true);
        navigate(to);
        const t = setTimeout(() => setCloudsActive(false), 600);
        timersRef.current.push(t);
        return;
      }

      playFlightChime();

      const from = {
        x: sRect.left + sRect.width / 2,
        y: sRect.top + sRect.height / 2,
      };
      const toPt = {
        x: tRect.left + tRect.width / 2,
        y: tRect.top + tRect.height / 2,
      };

      const midX = (from.x + toPt.x) / 2;
      const midY = Math.min(from.y, toPt.y) - Math.max(85, Math.abs(from.x - toPt.x) * 0.25);
      const ctrl = {
        x: midX,
        y: Math.max(24, midY),
      };

      const durationMs = 780;
      setFlight({
        id: `${Date.now()}`,
        from,
        ctrl,
        to: toPt,
        durationMs,
      });

      const t1 = setTimeout(() => {
        targetEl.classList.add('ring-2', 'ring-orange-400', 'transition-shadow');
        setCloudsActive(true);
        navigate(to);
      }, durationMs - 60);

      const t2 = setTimeout(() => {
        setFlight(null);
        targetEl.classList.remove('ring-2', 'ring-orange-400');
      }, durationMs + 180);

      const t3 = setTimeout(() => {
        setCloudsActive(false);
      }, durationMs + 650);

      timersRef.current.push(t1, t2, t3);
    },
    [navigate, clearPendingTimers]
  );

  return (
    <PlaneTransitionContext.Provider value={{ planeNavigate }}>
      {children}
      <PlaneFlightOverlay flight={flight} cloudsActive={cloudsActive} />
    </PlaneTransitionContext.Provider>
  );
}

export function usePlaneNavigate() {
  return useContext(PlaneTransitionContext).planeNavigate;
}
