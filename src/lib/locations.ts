export interface Site {
  id: string;
  nameEn: string;
  nameAr: string;
  lat: number;
  lon: number;
  zone: "inland" | "coastal";
}

export const SITES: Site[] = [
  { id: "liwa", nameEn: "Liwa Oasis", nameAr: "واحة ليوا", lat: 23.13, lon: 53.78, zone: "inland" },
  { id: "madinat-zayed", nameEn: "Madinat Zayed", nameAr: "مدينة زايد", lat: 23.65, lon: 53.7, zone: "inland" },
  { id: "ruwais", nameEn: "Ruwais Coast", nameAr: "ساحل الرويس", lat: 24.11, lon: 52.73, zone: "coastal" },
  { id: "al-sila", nameEn: "Al Sila", nameAr: "السلع", lat: 24.06, lon: 51.76, zone: "coastal" },
];

export const DEFAULT_SITE = SITES[0];

export function findSite(id: string | null | undefined): Site {
  return SITES.find((s) => s.id === id) ?? DEFAULT_SITE;
}
