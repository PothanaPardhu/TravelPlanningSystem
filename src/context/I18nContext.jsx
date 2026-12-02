import { createContext, useContext, useState } from 'react';
import { translateKey, UI_LANGUAGES } from '../utils/i18n.js';

const I18nContext = createContext({
  lang: 'en',
  setLang: () => {},
  t: (k) => k,
  languages: UI_LANGUAGES,
});

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem('tg_ui_lang');
      return ['en', 'hi', 'te'].includes(saved) ? saved : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = (next) => {
    const clean = ['en', 'hi', 'te'].includes(next) ? next : 'en';
    setLangState(clean);
    try {
      localStorage.setItem('tg_ui_lang', clean);
    } catch {
      // ignore storage errors
    }
  };

  const t = (key) => translateKey(lang, key);

  return (
    <I18nContext.Provider value={{ lang, setLang, t, languages: UI_LANGUAGES }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
