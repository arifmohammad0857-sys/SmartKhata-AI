import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  LanguageCode,
  SUPPORTED_LANGUAGES,
  TRANSLATIONS,
  TranslationDictionary,
} from '../i18n/translations';
import type { NavSection, PaymentMethod, TransactionCategory } from '../types';

const STORAGE_KEY = 'smartkhata_lang';

const VALID_CODES = new Set<LanguageCode>(SUPPORTED_LANGUAGES.map((l) => l.code));

function readStoredLanguage(): LanguageCode {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as LanguageCode | null;
    if (raw && VALID_CODES.has(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage access failures in restricted environments
  }
  return 'en';
}

export function interpolate(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in params ? String(params[key]) : `{${key}}`
  );
}

interface I18nContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  dict: TranslationDictionary;
  formatMsg: (template: string, params?: Record<string, string | number>) => string;
  getNavLabel: (section: NavSection) => string;
  getCategoryLabel: (category: TransactionCategory | string) => string;
  getPaymentMethodLabel: (method: PaymentMethod | string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<LanguageCode>(() => readStoredLanguage());

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Ignore storage write failures
    }
  }, [language]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    if (VALID_CODES.has(lang)) {
      setLanguageState(lang);
    }
  }, []);

  const dict = TRANSLATIONS[language];

  const formatMsg = useCallback(
    (template: string, params?: Record<string, string | number>) =>
      interpolate(template, params),
    []
  );

  const getNavLabel = useCallback(
    (section: NavSection) => dict.nav[section] ?? section,
    [dict]
  );

  const getCategoryLabel = useCallback(
    (category: TransactionCategory | string) => {
      if (category in dict.categories) {
        return dict.categories[category as TransactionCategory];
      }
      return category;
    },
    [dict]
  );

  const getPaymentMethodLabel = useCallback(
    (method: PaymentMethod | string) => {
      if (method in dict.paymentMethods) {
        return dict.paymentMethods[method as PaymentMethod];
      }
      return method;
    },
    [dict]
  );

  return (
    <I18nContext.Provider
      value={{
        language,
        setLanguage,
        dict,
        formatMsg,
        getNavLabel,
        getCategoryLabel,
        getPaymentMethodLabel,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
