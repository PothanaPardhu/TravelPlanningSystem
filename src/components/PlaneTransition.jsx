import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

function evalQuadBezier(p0, p1, p2, t) {
  const u = 1 - t;
  const x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x;
  const y = u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y;
  const dx = 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
  const dy = 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angle };
}

export function PlaneFlightOverlay({ flight, cloudsActive }) {
  const [pos, setPos] = useState(null);

  useEffect(() => {
    if (!flight) {
      setPos(null);
      return;
    }
    const { from, ctrl, to, durationMs } = flight;
    let rafId = 0;
    const start = performance.now();

    function step(now) {
      const elapsed = now - start;
      const rawT = Math.min(1, elapsed / durationMs);
      // Smooth easeInOutCubic
      const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      const pt = evalQuadBezier(from, ctrl, to, t);
      const scale = 1 + 0.45 * Math.sin(Math.PI * t);
      setPos({ ...pt, scale, t });
      if (rawT < 1) {
        rafId = requestAnimationFrame(step);
      }
    }

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [flight]);

  return (
    <>
      {/* Curved path + flying plane */}
      <AnimatePresence>
        {flight && (
          <motion.div
            key={flight.id}
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-[100] pointer-events-none overflow-hidden"
            aria-hidden="true"
          >
            <svg className="w-full h-full">
              <defs>
                <linearGradient id="tgContrailGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0284c7" stopOpacity="0.1" />
                  <stop offset="50%" stopColor="#0ea5e9" stopOpacity="0.65" />
                  <stop offset="100%" stopColor="#f97316" stopOpacity="0.85" />
                </linearGradient>
              </defs>
              <motion.path
                d={`M ${flight.from.x} ${flight.from.y} Q ${flight.ctrl.x} ${flight.ctrl.y} ${flight.to.x} ${flight.to.y}`}
                fill="none"
                stroke="url(#tgContrailGrad)"
                strokeWidth="2.5"
                strokeDasharray="6 6"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.9 }}
                animate={{ pathLength: 1, opacity: [0.9, 0.9, 0] }}
                transition={{ duration: flight.durationMs / 1000, ease: 'easeInOut' }}
              />
            </svg>

            {pos && (
              <>
                <div
                  style={{
                    transform: `translate3d(${pos.x - 5}px, ${pos.y - 5}px, 0)`,
                    opacity: Math.max(0.25, 1 - pos.t * 0.4),
                  }}
                  className="absolute top-0 left-0 w-2.5 h-2.5 rounded-full bg-sky-400/70 blur-[2px]"
                />
                <div
                  style={{
                    transform: `translate3d(${pos.x - 16}px, ${pos.y - 16}px, 0) rotate(${pos.angle}deg) scale(${pos.scale})`,
                  }}
                  className="absolute top-0 left-0 w-8 h-8 flex items-center justify-center drop-shadow-lg"
                >
                  <svg viewBox="0 0 24 24" className="w-7 h-7 text-sky-600 dark:text-sky-400">
                    <path
                      fill="currentColor"
                      d="M21.9 11.1L3.3 2.7c-.8-.4-1.6.4-1.2 1.2l3.1 6.6c.2.4.5.7 1 .8l8.8 1.7-8.8 1.7c-.5.1-.8.4-1 .8l-3.1 6.6c-.4.8.4 1.6 1.2 1.2l18.6-8.4c.7-.3.7-1.4 0-1.8z"
                    />
                  </svg>
                </div>
              </>
            )}

            {/* Landing pulse ring on target button */}
            {pos && pos.t > 0.88 && (
              <motion.div
                initial={{ scale: 0.4, opacity: 0.8 }}
                animate={{ scale: 2.2, opacity: 0 }}
                transition={{ duration: 0.45, ease: 'easeOut' }}
                style={{
                  left: flight.to.x - 20,
                  top: flight.to.y - 20,
                }}
                className="absolute w-10 h-10 rounded-full border-2 border-orange-500"
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Soft Clouds Sweep on page transition */}
      <AnimatePresence>
        {cloudsActive && (
          <motion.div
            key="clouds-sweep"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="fixed inset-0 z-[85] pointer-events-none overflow-hidden"
            aria-hidden="true"
          >
            <motion.svg
              viewBox="0 0 600 220"
              initial={{ x: '-30%', opacity: 0 }}
              animate={{ x: '115%', opacity: [0, 0.55, 0] }}
              transition={{ duration: 0.75, ease: 'easeOut' }}
              className="absolute top-[12%] left-0 w-[420px] text-white dark:text-slate-800 drop-shadow-xl"
            >
              <path
                fill="currentColor"
                d="M120 170h340c44 0 80-32 80-72 0-36-29-66-67-71-14-42-55-72-104-72-47 0-87 28-102 68-14-7-31-11-48-11-56 0-102 42-104 95-33 6-58 33-58 65 0 37 31 68 70 68z"
              />
            </motion.svg>
            <motion.svg
              viewBox="0 0 600 220"
              initial={{ x: '110%', opacity: 0 }}
              animate={{ x: '-35%', opacity: [0, 0.45, 0] }}
              transition={{ duration: 0.8, ease: 'easeOut' }}
              className="absolute bottom-[16%] left-0 w-[380px] text-sky-100 dark:text-slate-800/80"
            >
              <path
                fill="currentColor"
                d="M120 170h340c44 0 80-32 80-72 0-36-29-66-67-71-14-42-55-72-104-72-47 0-87 28-102 68-14-7-31-11-48-11-56 0-102 42-104 95-33 6-58 33-58 65 0 37 31 68 70 68z"
              />
            </motion.svg>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * Reusable <PlaneTransition /> page wrapper applying soft cloud-sweep entrance
 */
export function PlaneTransition({ children, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Orbiting plane around a vector globe while AI generates an itinerary
 */
export function GlobeOrbitLoader({ label = 'Crafting your age-aware itinerary...' }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 px-6 text-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="relative w-32 h-32 flex items-center justify-center mb-5">
        <svg viewBox="0 0 120 120" className="w-24 h-24 text-sky-500/80">
          <circle cx="60" cy="60" r="44" fill="none" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.25" />
          <ellipse cx="60" cy="60" rx="22" ry="44" fill="none" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.35" />
          <line x1="16" y1="60" x2="104" y2="60" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.3" />
          <path d="M22 40 Q60 48 98 40" fill="none" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.25" />
          <path d="M22 80 Q60 72 98 80" fill="none" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.25" />
        </svg>

        <motion.div
          animate={{ rotate: 360 }}
          transition={{ repeat: Infinity, duration: 2.4, ease: 'linear' }}
          className="absolute inset-0"
        >
          <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1">
            <svg viewBox="0 0 24 24" className="w-6 h-6 text-orange-500 rotate-90 drop-shadow">
              <path
                fill="currentColor"
                d="M21.9 11.1L3.3 2.7c-.8-.4-1.6.4-1.2 1.2l3.1 6.6c.2.4.5.7 1 .8l8.8 1.7-8.8 1.7c-.5.1-.8.4-1 .8l-3.1 6.6c-.4.8.4 1.6 1.2 1.2l18.6-8.4c.7-.3.7-1.4 0-1.8z"
              />
            </svg>
          </div>
        </motion.div>
      </div>
      <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{label}</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md">
        Balancing travel times, kid and senior breaks, and group ticket rules.
      </p>
    </div>
  );
}
