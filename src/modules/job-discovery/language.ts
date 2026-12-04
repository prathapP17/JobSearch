/**
 * Listing-language detection by common function words. Deliberately conservative:
 * returns null (unknown) when the text is short or no language clearly leads, so a
 * language filter never drops a listing it is unsure about.
 */
const WORDS: Record<string, string[]> = {
  en: ["the", "and", "with", "you", "our", "for", "will", "are", "your", "experience", "skills", "team", "work", "of", "to", "in"],
  de: ["und", "der", "die", "das", "mit", "für", "sie", "wir", "ihre", "eine", "einen", "bei", "auf", "kenntnisse", "erfahrung", "von"],
  fr: ["et", "les", "des", "une", "pour", "vous", "nous", "avec", "dans", "sur", "votre", "être", "expérience", "compétences", "du", "au"],
  es: ["y", "los", "las", "una", "para", "con", "del", "por", "experiencia", "nuestro", "nuestra", "tu", "su", "como", "en", "se"],
  nl: ["en", "het", "een", "van", "voor", "met", "je", "wij", "ons", "onze", "jouw", "ervaring", "bij", "zijn", "de", "op"],
  pt: ["e", "os", "as", "uma", "para", "com", "do", "da", "dos", "experiência", "você", "nosso", "nossa", "em", "no", "na"],
  it: ["e", "il", "gli", "una", "per", "con", "del", "della", "esperienza", "nostro", "nostra", "sei", "che", "di", "in", "un"],
};
export const LANGUAGE_LABEL: Record<string, string> = { en: "English", de: "German", fr: "French", es: "Spanish", nl: "Dutch", pt: "Portuguese", it: "Italian" };

export function detectLanguage(text: string | null | undefined): string | null {
  const toks = (text ?? "").toLowerCase().match(/[a-zà-öø-ÿ]+/g) ?? [];
  if (toks.length < 40) return null;
  const counts = Object.fromEntries(Object.keys(WORDS).map((l) => [l, 0])) as Record<string, number>;
  const sets = Object.entries(WORDS).map(([l, w]) => [l, new Set(w)] as const);
  for (const t of toks) for (const [l, s] of sets) if (s.has(t)) counts[l]++;
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const [[lang, top], [, second]] = ranked;
  // Needs a clear lead and a meaningful share of the text.
  if (top < toks.length * 0.08 || top < second * 1.5) return null;
  return lang;
}
