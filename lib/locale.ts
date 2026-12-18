import { cookies } from "next/headers";
import { cache } from "react";

export const localeCookie = "zcr_locale";
export const getLocale = cache(async () =>
  (await cookies()).get(localeCookie)?.value === "pt-BR" ? "pt-BR" : "en",
);

export async function translator() {
  const locale = await getLocale();
  return (english: string, portuguese: string) => locale === "pt-BR" ? portuguese : english;
}
