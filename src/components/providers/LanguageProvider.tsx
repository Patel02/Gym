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
  championships: {
    badge: string;
    title: string;
    subtitle: string;
    calendarTab: string;
    divisionsTab: string;
    mqtTab: string;
    watchLiveBtn: string;
    circularsBtn: string;
  };
  live: {
    badge: string;
    heading: string;
    subheading: string;
  };
  dashboard: {
    scoreboardTab: string;
    diagnosticTab: string;
    warmupBtn: string;
    certBtn: string;
    storyCardBtn: string;
  };
  tools: {
    badge: string;
    heading: string;
    subheading: string;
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
    championships: {
      badge: "2027 Sanctioned Calendar",
      title: "Championships 2027",
      subtitle: "Verified under IPF technical rules, calibrated plates, national referees, and clean-sport standards.",
      calendarTab: "2027 Championship Calendar",
      divisionsTab: "Divisions & Weight Classes",
      mqtTab: "Qualification Standards (MQT)",
      watchLiveBtn: "Watch Live Stage",
      circularsBtn: "Download Circulars & Forms",
    },
    live: {
      badge: "LIVE MATCH DAY BROADCAST",
      heading: "Match Day Live Arena",
      subheading: "Attempt-by-attempt Squat, Bench & Deadlift referee lights & GL standings",
    },
    dashboard: {
      scoreboardTab: "Official Attempt Scoreboard",
      diagnosticTab: "Coach & Technical Diagnostic",
      warmupBtn: "Warm-Up & Plate Planner",
      certBtn: "Official Certificate",
      storyCardBtn: "Download Story Card",
    },
    tools: {
      badge: "Goodlift Engine",
      heading: "Strength Percentile & GL Calculator",
      subheading: "Calculate IPF GL Points, DOTS, and Wilks scores alongside 65%-95% peaking sets.",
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
    championships: {
      badge: "2027 आधिकारिक कैलेंडर",
      title: "चैंपियनशिप 2027",
      subtitle: "IPF तकनीकी नियमों, कैलिब्रेटेड प्लेट्स और प्रमाणित रेफरी पैनल के अंतर्गत आयोजित प्रतियोगिताएं।",
      calendarTab: "2027 चैंपियनशिप कैलेंडर",
      divisionsTab: "डिवीजन और वजन वर्ग",
      mqtTab: "योग्यता मानक (MQT)",
      watchLiveBtn: "लाइव स्टेज देखें",
      circularsBtn: "सर्कुलर और फॉर्म",
    },
    live: {
      badge: "लाइव मैच डे ब्रॉडकास्ट",
      heading: "मैच डे लाइव अरीना",
      subheading: "हर अटेम्प्ट के स्क्वाट, बेंच, डेडलिफ्ट स्कोर और रेफरी लाइट्स लाइव देखें",
    },
    dashboard: {
      scoreboardTab: "आधिकारिक स्कोरबोर्ड",
      diagnosticTab: "कोच और तकनीकी विश्लेषण",
      warmupBtn: "वार्म-अप और प्लेट प्लानर",
      certBtn: "आधिकारिक प्रमाणपत्र",
      storyCardBtn: "स्टोरी कार्ड डाउनलोड",
    },
    tools: {
      badge: "गुडलिफ्ट इंजन",
      heading: "स्ट्रेंथ और IPF GL कैलकुलेटर",
      subheading: "अपना आधिकारिक IPF GL, DOTS और Wilks स्कोर व 1RM पीकिंग चार्ट निकालें।",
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
    championships: {
      badge: "2027 અધિકૃત કેલેન્ડર",
      title: "ચેમ્પિયનશિપ 2027",
      subtitle: "IPF ટેકનિકલ નિયમો, કેલિબ્રેટેડ પ્લેટ્સ અને પ્રમાણિત રેફરી પેનલ હેઠળ સ્પર્ધાઓ.",
      calendarTab: "2027 ચેમ્પિયનશિપ કેલેન્ડર",
      divisionsTab: "વિભાગો અને વજન વર્ગ",
      mqtTab: "ક્વોલિફિકેશન ધોરણો (MQT)",
      watchLiveBtn: "લાઇવ સ્ટેજ જુઓ",
      circularsBtn: "સર્ક્યુલર અને ફોર્મ",
    },
    live: {
      badge: "લાઇવ મેચ ડે બ્રોડકાસ્ટ",
      heading: "મેચ ડે લાઇવ અરીના",
      subheading: "દરેક પ્રયાસના સ્ક્વોટ, બેન્ચ, ડેડલિફ્ટ સ્કોર અને રેફરી લાઇટ્સ લાઇવ જુઓ",
    },
    dashboard: {
      scoreboardTab: "અધિકૃત સ્કોરબોર્ડ",
      diagnosticTab: "કોચ અને ટેકનિકલ વિશ્લેષણ",
      warmupBtn: "વોર્મ-અપ અને પ્લેટ પ્લાનર",
      certBtn: "અધિકૃત પ્રમાણપત્ર",
      storyCardBtn: "સ્ટોરી કાર્ડ ડાઉનલોડ",
    },
    tools: {
      badge: "ગુડલિફ્ટ એન્જિન",
      heading: "સ્ટ્રેન્થ અને IPF GL કેલ્ક્યુલેટર",
      subheading: "તમારા સત્તાવાર IPF GL, DOTS અને Wilks સ્કોર તેમજ પીકિંગ ટકાવારી ગણો.",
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
