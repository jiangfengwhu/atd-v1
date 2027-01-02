function areStringArraysEqual(
  a: readonly string[],
  b: readonly string[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function buildBookmarkCollectionNamesByPost(
  collectionIdsByPost: Readonly<Record<string, readonly string[]>>,
  collectionNameMap: ReadonlyMap<string, string>,
  prevMap?: ReadonlyMap<string, string[]>,
  emptyNames: string[] = [],
): Map<string, string[]> {
  const nextMap = new Map<string, string[]>();
  for (const [postId, collectionIds] of Object.entries(collectionIdsByPost)) {
    const resolvedNames: string[] = [];
    for (const cid of collectionIds) {
      const name = collectionNameMap.get(cid);
      if (name) {
        resolvedNames.push(name);
      }
    }
    if (resolvedNames.length === 0) {
      nextMap.set(postId, emptyNames);
      continue;
    }
    const prevNames = prevMap?.get(postId);
    if (prevNames && areStringArraysEqual(prevNames, resolvedNames)) {
      nextMap.set(postId, prevNames);
    } else {
      nextMap.set(postId, resolvedNames);
    }
  }
  return nextMap;
}
