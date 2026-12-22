// Reading wiki.ablebodied.org's public pages, for handcycles.mjs and organizations.mjs.
export async function get(url) {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url).catch(() => undefined);
    if (response?.ok) return response;
    if (attempt === 4) throw new Error(`${url}: ${response?.status ?? 'no answer'}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
  }
}
export const read = async (url) => (await get(url)).text();

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
export const text = (html = '') =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([\da-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name) => ENTITIES[name])
    .replace(/\s+/g, ' ')
    .trim();

/** Runs `work` on each of `items`, a few at a time, and keeps their order. */
export async function each(items, work, atOnce = 6) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
  return results;
}
