"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export type AppLocale = "en" | "hi" | "gu";

const STORAGE_KEY = "wpi_locale";

type Dictionary = {
  nav: {
    about: string;
    coaching: string;
    championships: string;
    rankings: string;
    rules: string;
    services: string;
    facility: string;
    liveArena: string;
    login: string;
    joinFederation: string;
    dashboard: string;
  };
  hero: {
    registerBtn: string;
    dashboardBtn: string;
    scheduleBtn: string;
    liveArenaPill: string;
    rankingsPill: string;
    recordsPill: string;
    toolsPill: string;
  };
};

const DICTIONARIES: Record<AppLocale, Dictionary> = {
  en: {
    nav: {
      about: "About",
      coaching: "Coaching",
      championships: "Championships",
      rankings: "Rankings",
      rules: "IPF Rules",
      services: "Services",
      facility: "Facility",
      liveArena: "LIVE ARENA",
      login: "Login",
      joinFederation: "Join Federation",
      dashboard: "Dashboard",
    },
    hero: {
      registerBtn: "Register As Athlete",
      dashboardBtn: "Go To Dashboard",
      scheduleBtn: "Championship Schedule",
      liveArenaPill: "Live Arena",
      rankingsPill: "State Rankings",
      recordsPill: "National Records",
      toolsPill: "Lifter Tools",
    },
  },
  hi: {
    nav: {
      about: "परिचय",
      coaching: "कोचिंग",
      championships: "चैंपियनशिप",
      rankings: "रैंकिंग",
      rules: "IPF नियम",
      services: "सेवाएं",
      facility: "ट्रेनिंग हॉल",
      liveArena: "लाइव अरीना",
      login: "लॉगिन",
      joinFederation: "फेडरेशन जुड़ें",
      dashboard: "डैशबोर्ड",
    },
    hero: {
      registerBtn: "एथलीट रजिस्ट्रेशन",
      dashboardBtn: "डैशबोर्ड खोलें",
      scheduleBtn: "चैंपियनशिप कैलेंडर",
      liveArenaPill: "लाइव अरीना",
      rankingsPill: "राज्य रैंकिंग",
      recordsPill: "राष्ट्रीय रिकॉर्ड",
      toolsPill: "लिफ्टर टूल्स",
    },
  },
  gu: {
    nav: {
      about: "પરિચય",
      coaching: "કોચિંગ",
      championships: "ચેમ્પિયનશિપ",
      rankings: "રેન્કિંગ",
      rules: "IPF નિયમો",
      services: "સેવાઓ",
      facility: "ટ્રેનિંગ હોલ",
      liveArena: "લાઇવ અરીના",
      login: "લોગિન",
      joinFederation: "ફેડરેશન જોડાઓ",
      dashboard: "ડેશબોર્ડ",
    },
    hero: {
      registerBtn: "એથ્લીટ રજીસ્ટ્રેશન",
      dashboardBtn: "ડેશબોર્ડ ખોલો",
      scheduleBtn: "ચેમ્પિયનશિપ કેલેન્ડર",
      liveArenaPill: "લાઇવ અરીના",
      rankingsPill: "રાજ્ય રેન્કિંગ",
      recordsPill: "રાષ્ટ્રીય રેકોર્ડ્સ",
      toolsPill: "લિફ્ટર ટૂલ્સ",
    },
  },
};

interface LanguageContextValue {
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  t: Dictionary;
}

const LanguageContext = createContext<LanguageContextValue>({
  locale: "en",
  setLocale: () => {},
  t: DICTIONARIES.en,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) as AppLocale | null;
      if (saved === "en" || saved === "hi" || saved === "gu") {
        queueMicrotask(() => setLocaleState(saved));
      }
    } catch {
      // Ignore storage access failures
    }
  }, []);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = `${STORAGE_KEY}=${next}; path=/; max-age=31536000; SameSite=Lax`;
    } catch {
      // Ignore storage write errors
    }
  }, []);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t: DICTIONARIES[locale] }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
