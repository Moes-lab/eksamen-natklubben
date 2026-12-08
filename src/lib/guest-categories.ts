// The four guest categories and the club's definition of each (FR-008, US-15).
//
// PENDING Å-06: the club has not yet confirmed what counts as a "paying guest" or a
// "companion", or whether the guest list, bakkemønt and companions count towards the guest
// total (systemkrav 5.3, Å-06). The wording below is a working draft built from the
// interview and SIPOC notes. Change the definitions here and nowhere else.

export const GUEST_DEFINITIONS_PENDING = true;

export const GUEST_CATEGORIES = [
  {
    key: "paying",
    label: "Betalende gæster",
    definition: "Gæster, der har betalt entré ved døren.",
  },
  {
    key: "guestList",
    label: "Gæsteliste",
    definition: "Gæster, der kommer ind uden at betale, fordi de står på gæstelisten.",
  },
  {
    key: "regularPlusOne",
    label: "Bakkemønt",
    definition: "Gratis entré med +1 til stamgæster. Tæl både stamgæsten og +1'eren.",
  },
  {
    key: "companions",
    label: "Ledsagere",
    definition: "Gæster, der følger med en anden gæst eller en artist og ikke selv har betalt.",
  },
] as const;

export type GuestCategoryKey = (typeof GUEST_CATEGORIES)[number]["key"];

export const GUEST_DEFINITIONS_NOTICE =
  "Definitionerne afventer afklaring med Natklubben (Å-06) og kan blive rettet.";
