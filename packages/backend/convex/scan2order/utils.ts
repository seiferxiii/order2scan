export const defaultBusinessHours = [
  { day: "monday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "tuesday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "wednesday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "thursday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "friday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "saturday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
  { day: "sunday", isOpen: true, opensAt: "09:00", closesAt: "21:00" },
] as const;

export function normalizeSlug(value: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (slug.length < 3) {
    throw new Error("Slug must contain at least 3 letters or numbers.");
  }

  return slug;
}

export function trimOptional(value: string | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function toTitleCase(value: string) {
  return value
    .split("_")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(" ");
}
