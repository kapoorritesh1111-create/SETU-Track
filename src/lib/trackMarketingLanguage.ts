export const TRACK_LANGUAGE_COOKIE = "setutrack_marketing_language";
export const TRACK_LANGUAGE_HEADER = "x-setu-track-marketing-language";

export type TrackMarketingLanguage = "en" | "ka";

export function trackLanguage(value: unknown): TrackMarketingLanguage | undefined {
  return value === "en" || value === "ka" ? value : undefined;
}

export function trackMarketingLanguage({
  selected, saved, country, acceptLanguage,
}: {
  selected?: unknown; saved?: unknown; country?: string | null; acceptLanguage?: string | null;
}): TrackMarketingLanguage {
  const explicit = trackLanguage(selected) ?? trackLanguage(saved);
  if (explicit) return explicit;
  if (country?.trim().toUpperCase() === "GE") return "ka";
  const preferences = (acceptLanguage ?? "").split(",").map(value => {
    const [tag, ...params] = value.trim().toLowerCase().split(";");
    const q = params.find(part => part.trim().startsWith("q="))?.trim().slice(2);
    return { language: trackLanguage(tag.split("-")[0]), rank: q === undefined ? 1 : Number(q) };
  }).filter(({language, rank}) => language && rank > 0 && rank <= 1)
    .sort((first, second) => second.rank - first.rank);
  return preferences[0]?.language ?? "en";
}
