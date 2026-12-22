export type LocaleCode = "en" | "hi" | "gu";

const ROUTE_DICT = {
  en: {
    championshipsTitle: "2027 Championships & Meet Entries",
    championshipsSubtitle: "Sanctioned State & National Meets",
    dashboardTitle: "Athlete Headquarters",
    dashboardSubtitle: "Manage your competitive profile, memberships, and records",
    liveArenaTitle: "Live Competition Arena",
    liveArenaSubtitle: "Real-Time Match Day Scoreboard",
    toolsTitle: "Powerlifting Utility Suite",
    toolsSubtitle: "IPF GL, Attempt War Room, Plate Loader & Refeed Calculators",
  },
  hi: {
    championshipsTitle: "2027 चैंपियनशिप और प्रवेश",
    championshipsSubtitle: "मान्यता प्राप्त राज्य और राष्ट्रीय प्रतियोगिताएं",
    dashboardTitle: "एथलीट डैशबोर्ड",
    dashboardSubtitle: "अपनी प्रोफाइल, सदस्यता और रिकॉर्ड्स प्रबंधित करें",
    liveArenaTitle: "लाइव प्रतियोगिता एरीना",
    liveArenaSubtitle: "रियल-टाइम मैच डे स्कोरबोर्ड",
    toolsTitle: "पावरलिफ्टिंग टूल सूट",
    toolsSubtitle: "IPF GL, अटेम्प्ट प्लानर, प्लेट लोडर और रीफीड कैलकुलेटर",
  },
  gu: {
    championshipsTitle: "2027 ચેમ્પિયનશિપ અને નોંધણી",
    championshipsSubtitle: "માન્યતા પ્રાપ્ત રાજ્ય અને રાષ્ટ્રીય સ્પર્ધાઓ",
    dashboardTitle: "એથ્લીટ ડેશબોર્ડ",
    dashboardSubtitle: "તમારી પ્રોફાઇલ, મેમ્બરશિપ અને રેકોર્ડ્સ મેનેજ કરો",
    liveArenaTitle: "લાઇવ સ્પર્ધા એરેના",
    liveArenaSubtitle: "રીઅલ-ટાઇમ મેચ ડે સ્કોરબોર્ડ",
    toolsTitle: "પાવરલિફ્ટિંગ ટૂલ સ્યુટ",
    toolsSubtitle: "IPF GL, અટેમ્પ્ટ પ્લાનર, પ્લેટ લોડર અને રીફીડ કેલ્ક્યુલેટર",
  },
} as const;

export function getRouteCopy(locale: string | null | undefined) {
  const key: LocaleCode = locale === "hi" || locale === "gu" ? locale : "en";
  return ROUTE_DICT[key];
}
