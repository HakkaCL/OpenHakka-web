export function buildEntryBibtex({
  key,
  title,
  path,
  builtAt,
}: {
  key: string;
  title: string;
  path: string;
  builtAt?: string;
}): string {
  const year = (builtAt || "2026").slice(0, 4);
  const url = `https://openhakka.com${path.startsWith("/") ? path : `/${path}`}`;
  return `@misc{${key},\n  author = {{OpenHakka / HakkaCL Contributors}},\n  title = {${title} — OpenHakka Open Dictionary},\n  year = {${year}},\n  url = {${url}}\n}`;
}
