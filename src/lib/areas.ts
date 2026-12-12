// Areas of Kanpur people can pick on their profile. Names are in the
// "areas" section of the dictionaries, so they show in English or Hindi.
export const AREAS = [
  "kakadeo", "swaroopNagar", "kalyanpur", "iitKanpur", "civilLines", "aryaNagar",
  "kidwaiNagar", "govindNagar", "barra", "shyamNagar", "panki", "rawatpur",
  "tilakNagar", "gumti", "harshNagar", "juhi", "naubasta", "kamlaNagar",
  "ashokNagar", "vishnupuri", "azadNagar", "keshavNagar", "jajmau", "chakeri",
  "yashodaNagar", "lalBangla", "other",
] as const;

export type Area = (typeof AREAS)[number];

export function isArea(value: string): value is Area {
  return (AREAS as readonly string[]).includes(value);
}
