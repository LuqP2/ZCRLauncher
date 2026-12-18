import tables from "@/shared/tables.json";

export { tables };
export type Table = (typeof tables)[number];
export const findTable = (slug: string | null) => tables.find((table) => table.slug === slug);
export const accents = {
  vinho: { labels: ["Burgundy", "Vinho"], value: "#79283b" },
  petroleo: { labels: ["Deep teal", "Petróleo"], value: "#205c61" },
  cobre: { labels: ["Copper", "Cobre"], value: "#9b4c30" },
  violeta: { labels: ["Violet", "Violeta"], value: "#574579" },
} as const;

export function localDay(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(date);
}
