import { useState } from 'react';
import { Compass } from 'lucide-react';

export function SafeImage({ src, alt, className = '', fallbackTitle = '' }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-sky-100 via-teal-50 to-orange-50 dark:from-slate-800 dark:via-slate-800 dark:to-slate-900 text-slate-600 dark:text-slate-300 p-4 ${className}`}
        role="img"
        aria-label={alt || fallbackTitle || 'Destination view'}
      >
        <Compass className="w-7 h-7 text-sky-600 dark:text-sky-400 mb-1.5" />
        {fallbackTitle && (
          <span className="text-xs font-medium text-center line-clamp-1">{fallbackTitle}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
