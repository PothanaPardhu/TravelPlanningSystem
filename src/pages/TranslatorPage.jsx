import { useEffect, useState } from 'react';
import {
  Languages,
  ArrowLeftRight,
  Copy,
  Volume2,
  Mic,
  MicOff,
  Star,
  Loader2,
} from 'lucide-react';
import { useToast } from '../context/ToastContext.jsx';
import { api } from '../services/api.js';
import { PlaneTransition } from '../components/PlaneTransition.jsx';

export default function TranslatorPage() {
  const { showToast } = useToast();

  const [languages, setLanguages] = useState([]);
  const [phrases, setPhrases] = useState([]);
  const [favorites, setFavorites] = useState([]);

  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('hi');
  const [sourceText, setSourceText] = useState('Hello! Can you recommend vegetarian food nearby?');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    const cacheKey = `tg_offline_phrases_${targetLang}`;
    api
      .getTranslatorMeta(targetLang)
      .then((res) => {
        setLanguages(res.languages || []);
        setPhrases(res.phrases || []);
        setFavorites(res.favorites || []);
        try {
          localStorage.setItem(cacheKey, JSON.stringify({
            languages: res.languages || [],
            phrases: res.phrases || [],
            favorites: res.favorites || [],
          }));
        } catch {
          // ignore storage quota errors
        }
      })
      .catch(() => {
        try {
          const cached = localStorage.getItem(cacheKey);
          if (cached) {
            const parsed = JSON.parse(cached);
            setLanguages(parsed.languages || []);
            setPhrases(parsed.phrases || []);
            setFavorites(parsed.favorites || []);
          }
        } catch {
          // ignore parse errors
        }
      });
  }, [targetLang]);

  const handleTranslate = async (e) => {
    if (e) e.preventDefault();
    if (!sourceText.trim()) return;
    setLoading(true);
    try {
      const res = await api.translateText({
        text: sourceText.trim(),
        sourceLang,
        targetLang,
      });
      setResult(res);
    } catch (err) {
      showToast(err.message || 'Translation failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSwap = () => {
    if (sourceLang === 'auto') {
      showToast('Select a specific source language before swapping.', 'info');
      return;
    }
    const prevSrc = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(prevSrc);
    if (result?.translatedText) {
      setSourceText(result.translatedText);
      setResult(null);
    }
  };

  const speakText = (text, langCode) => {
    if (!('speechSynthesis' in window) || !text) {
      showToast('Text-to-speech is not supported in this browser.', 'info');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = langCode || 'en';
    window.speechSynthesis.speak(utter);
  };

  const startVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Speech-to-text is not supported in this browser.', 'info');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = sourceLang === 'auto' ? 'en-US' : sourceLang;
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (evt) => {
      const transcript = evt.results?.[0]?.[0]?.transcript;
      if (transcript) setSourceText(transcript);
    };
    rec.start();
  };

  const copyText = async (txt) => {
    try {
      await navigator.clipboard.writeText(txt);
      showToast('Copied to clipboard!');
    } catch {
      showToast('Copy failed', 'error');
    }
  };

  const toggleFav = async (phrase) => {
    try {
      const res = await api.toggleFavoritePhrase(phrase);
      setFavorites(res.favorites || []);
      showToast(res.saved ? 'Phrase saved to favorites' : 'Removed from favorites', res.saved ? 'success' : 'info');
    } catch {
      showToast('Could not update favorites', 'error');
    }
  };

  return (
    <PlaneTransition className="space-y-7">
      <div>
        <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
          Live Travel Translator
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Instant Gemini translation across 30+ languages with pronunciation, voice input, and phrasebooks.
        </p>
      </div>

      {/* Main Translator Box */}
      <form
        onSubmit={handleTranslate}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            className="flex-1 min-w-[150px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium"
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap languages"
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <select
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="flex-1 min-w-[150px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm font-medium"
          >
            {languages
              .filter((l) => l.code !== 'auto')
              .map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2">
            <textarea
              rows={4}
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Type or speak a travel phrase..."
              className="w-full bg-transparent text-sm focus:outline-none resize-none"
            />
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={startVoiceInput}
                className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg ${
                  listening
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {listening ? 'Listening...' : 'Speak'}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 disabled:opacity-60"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
                Translate
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="text-sm font-medium text-slate-900 dark:text-white min-h-[76px]">
                {result ? (
                  result.translatedText
                ) : (
                  <span className="text-slate-400">Translation output will appear here.</span>
                )}
              </div>
              {result?.pronunciation && (
                <div className="text-xs text-sky-700 dark:text-sky-300">
                  Pronunciation: {result.pronunciation}
                </div>
              )}
              {result?.usageNote && (
                <div className="text-xs text-slate-500 dark:text-slate-400">{result.usageNote}</div>
              )}
            </div>
            {result && (
              <div className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => speakText(result.translatedText, targetLang)}
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <Volume2 className="w-3.5 h-3.5" /> Listen
                </button>
                <button
                  type="button"
                  onClick={() => copyText(result.translatedText)}
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
                <button
                  type="button"
                  onClick={() =>
                    toggleFav({
                      category: 'Custom',
                      en: sourceText,
                      local: result.translatedText,
                      pronunciation: result.pronunciation || '',
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500" /> Save Phrase
                </button>
              </div>
            )}
          </div>
        </div>
      </form>

      {/* Travel Phrasebook + Favorites */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display font-semibold text-base">Essential Travel Phrasebook</h2>
          <div className="space-y-3">
            {phrases.map((p, idx) => {
              const isFav = favorites.some((f) => f.local === p.local && f.en === p.en);
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                      {p.category}
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {p.local}
                    </div>
                    <div className="text-xs text-slate-500">{p.en}</div>
                    {p.pronunciation && (
                      <div className="text-[11px] text-slate-400">Say: {p.pronunciation}</div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => speakText(p.local, targetLang)}
                      aria-label="Speak phrase"
                      className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFav(p)}
                      aria-label="Favorite phrase"
                      className={`p-2 rounded-lg ${
                        isFav ? 'text-amber-500' : 'text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display font-semibold text-base">
            Saved Favorite Phrases ({favorites.length})
          </h2>
          {favorites.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Star any translated text or phrasebook entry to keep it pinned here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {favorites.map((fav, idx) => (
                <div
                  key={fav.id || idx}
                  className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-semibold">{fav.local}</div>
                    <div className="text-xs text-slate-500">{fav.en}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFav(fav)}
                    className="text-amber-500 p-1"
                    aria-label="Remove favorite"
                  >
                    <Star className="w-4 h-4 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </PlaneTransition>
  );
}
