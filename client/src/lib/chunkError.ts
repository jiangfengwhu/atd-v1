export function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false;
  const text = `${error.name || ''} ${error.message || ''}`;
  return (
    /ChunkLoadError/i.test(text) ||
    /Loading chunk [\d\w-]+ failed/i.test(text) ||
    /Failed to fetch dynamically imported module/i.test(text) ||
    /Importing a module script failed/i.test(text) ||
    /error loading dynamically imported module/i.test(text)
  );
}
