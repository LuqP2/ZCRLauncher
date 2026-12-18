"use client";

import { Globe } from "lucide-react";
import { setLanguage } from "@/app/actions";

export function LanguagePicker({ locale }: { locale: "en" | "pt-BR" }) {
  return <form action={setLanguage} className="language-picker">
    <Globe size={16} aria-hidden="true" />
    <select key={locale} name="locale" defaultValue={locale}
      aria-label={locale === "en" ? "Language" : "Idioma"}
      onChange={(event) => event.currentTarget.form?.requestSubmit()}>
      <option value="en" lang="en">English</option>
      <option value="pt-BR" lang="pt-BR">Português</option>
    </select>
    <noscript><button type="submit">{locale === "en" ? "Apply" : "Aplicar"}</button></noscript>
  </form>;
}
