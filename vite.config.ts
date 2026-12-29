import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import type { GetModuleInfo } from 'rollup';
import { defineConfig, type Plugin } from 'vite';
import {
  PUBLIC_ROUTE_PRELOAD_MANIFEST_FILE,
  type PublicRouteModulePreloadCandidate,
  selectPublicRouteModulePreloadHrefs,
} from './shared/public-route-preload';

const EXCLUDED_PUBLIC_PRELOAD_PREFIXES = [
  'vendor-react-',
  'vendor-radix-',
  'vendor-icons-',
  'icons-deferred-',
  'AdminPage-',
  'SettingsPage-',
  'adminApi-',
  'PostComposer-',
  'useMentionAutocomplete-',
  'userHoverCardCache-',
  'DiscoverSidebar-',
  'FeedFilterPanel-',
  'TopicContextBanner-',
  'MobileTopicsBar-',
  'PostPollCard-',
  'RepostMenu-',
  'SafetyActionMenu-',
  'SharePostMenu-',
  'UserHoverCard-',
  'ConfirmDialog-',
  'NotificationPreferencesDialog-',
  'NewDmDialog-',
  'MuteOptionsDialog-',
  'PostEditHistoryDialog-',
  'PostEditorForm-',
  'PostInteractionsDialog-',
  'ReportDialog-',
  'AddToListDialog-',
  'FeaturedTagsManager-',
  'ProfileQrShareDialog-',
];

const LUCIDE_MODULE_RE = /[\\/]node_modules[\\/]lucide-react[\\/]/;
const LUCIDE_ICON_FILE_RE = /\/lucide-react\/dist\/esm\/icons\/([^/]+)$/;

let cachedLucideAliasMap: Map<string, string> | null = null;

function getLucideAliasToIconFileMap(): Map<string, string> {
  if (cachedLucideAliasMap) {
    return cachedLucideAliasMap;
  }
  const map = new Map<string, string>();
  const barrelPath = path.resolve(
    __dirname,
    'node_modules/lucide-react/dist/esm/lucide-react.js',
  );
  if (fs.existsSync(barrelPath)) {
    const barrelCode = fs.readFileSync(barrelPath, 'utf8');
    for (const match of barrelCode.matchAll(
      /export\s*\{([^}]+)\}\s*from\s*['"]\.\/icons\/([^'"]+)['"]/g,
    )) {
      const iconFile = match[2];
      for (const aliasMatch of match[1].matchAll(/default\s+as\s+(\w+)/g)) {
        map.set(aliasMatch[1], iconFile);
      }
    }
  }
  cachedLucideAliasMap = map;
  return map;
}

function createLucideIconChunkResolver() {
  let firstScreenIconFiles: Set<string> | null = null;

  const getFirstScreenIconFiles = (
    getModuleInfo: GetModuleInfo,
  ): Set<string> => {
    if (firstScreenIconFiles) {
      return firstScreenIconFiles;
    }

    const aliasMap = getLucideAliasToIconFileMap();
    const visitedAppModules = new Set<string>();
    const queue = [
      path.resolve(__dirname, 'client/src/main.tsx'),
      path.resolve(__dirname, 'client/src/pages/CommunityPage.tsx'),
    ];

    while (queue.length > 0) {
      const current = queue.shift();
      if (
        !current ||
        visitedAppModules.has(current) ||
        LUCIDE_MODULE_RE.test(current)
      ) {
        continue;
      }
      visitedAppModules.add(current);
      const info = getModuleInfo(current);
      if (!info) continue;
      for (const importedId of info.importedIds) {
        if (
          !visitedAppModules.has(importedId) &&
          !LUCIDE_MODULE_RE.test(importedId)
        ) {
          queue.push(importedId);
        }
      }
    }

    const iconFiles = new Set<string>();
    for (const moduleId of visitedAppModules) {
      const ast = getModuleInfo(moduleId)?.ast as
        | {
            body?: Array<{
              type?: string;
              source?: { value?: unknown };
              specifiers?: Array<{
                type?: string;
                imported?: { name?: string };
              }>;
            }>;
          }
        | null
        | undefined;
      if (!ast || !Array.isArray(ast.body)) continue;
      for (const node of ast.body) {
        if (
          node.type === 'ImportDeclaration' &&
          node.source?.value === 'lucide-react' &&
          Array.isArray(node.specifiers)
        ) {
          for (const spec of node.specifiers) {
            const importedName =
              spec.type === 'ImportSpecifier' ? spec.imported?.name : undefined;
            if (!importedName) continue;
            const iconFile = aliasMap.get(importedName);
            if (iconFile) {
              iconFiles.add(iconFile);
            }
          }
        }
      }
    }

    firstScreenIconFiles = iconFiles;
    return iconFiles;
  };

  return (id: string, getModuleInfo: GetModuleInfo): string | undefined => {
    if (!LUCIDE_MODULE_RE.test(id)) {
      return undefined;
    }
    const normalized = id.replace(/\\/g, '/');
    const iconMatch = normalized.match(LUCIDE_ICON_FILE_RE);
    if (!iconMatch) {
      return 'icons-core';
    }
    return getFirstScreenIconFiles(getModuleInfo).has(iconMatch[1])
      ? 'icons-core'
      : 'icons-deferred';
  };
}

const resolveLucideIconChunk = createLucideIconChunkResolver();

function publicRoutePreloadManifestPlugin(): Plugin {
  return {
    name: 'public-route-preload-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunksByFileName = new Map<
        string,
        { fileName: string; isEntry: boolean; imports: string[]; bytes: number }
      >();

      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk') {
          chunksByFileName.set(output.fileName, {
            fileName: output.fileName,
            isEntry: output.isEntry,
            imports: output.imports,
            bytes: Buffer.byteLength(output.code, 'utf8'),
          });
        }
      }

      const initialPreloaded = new Set<string>();
      const entryQueue: string[] = [];
      for (const chunk of chunksByFileName.values()) {
        if (chunk.isEntry) {
          entryQueue.push(chunk.fileName);
        }
      }
      while (entryQueue.length > 0) {
        const current = entryQueue.shift();
        if (!current || initialPreloaded.has(current)) continue;
        initialPreloaded.add(current);
        const chunk = chunksByFileName.get(current);
        if (!chunk) continue;
        for (const imported of chunk.imports) {
          if (!initialPreloaded.has(imported)) {
            entryQueue.push(imported);
          }
        }
      }

      const communityEntry = Array.from(chunksByFileName.values()).find(
        (chunk) =>
          chunk.fileName.startsWith('assets/CommunityPage-') &&
          chunk.fileName.endsWith('.js'),
      );
      if (!communityEntry) {
        return;
      }

      const visited = new Set<string>();
      const queue = [communityEntry.fileName];
      const rawCandidates: PublicRouteModulePreloadCandidate[] = [];

      while (queue.length > 0) {
        const current = queue.shift();
        if (!current || visited.has(current)) continue;
        visited.add(current);

        const chunk = chunksByFileName.get(current);
        const baseName = path.posix.basename(current);
        const isExcluded =
          initialPreloaded.has(current) ||
          EXCLUDED_PUBLIC_PRELOAD_PREFIXES.some((prefix) =>
            baseName.startsWith(prefix),
          );

        if (!isExcluded && current.endsWith('.js')) {
          rawCandidates.push({
            href: `/${current}`,
            bytes: chunk?.bytes ?? 0,
          });
        }

        if (!chunk) continue;
        for (const imported of chunk.imports) {
          if (!visited.has(imported)) {
            queue.push(imported);
          }
        }
      }

      const community = selectPublicRouteModulePreloadHrefs(rawCandidates);
      this.emitFile({
        type: 'asset',
        fileName: PUBLIC_ROUTE_PRELOAD_MANIFEST_FILE,
        source: `${JSON.stringify({ community }, null, 2)}\n`,
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), publicRoutePreloadManifestPlugin()],
  root: path.resolve(__dirname, 'client'),
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'client/src'),
      '@shared': path.resolve(__dirname, 'shared'),
    },
  },
  build: {
    outDir: path.resolve(__dirname, 'dist/client'),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks(id, { getModuleInfo }) {
          if (
            /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)
          ) {
            return 'vendor-react';
          }
          if (/[\\/]node_modules[\\/]@radix-ui[\\/]/.test(id)) {
            return 'vendor-radix';
          }
          const lucideChunk = resolveLucideIconChunk(id, getModuleInfo);
          if (lucideChunk) {
            return lucideChunk;
          }
          if (
            /[\\/]shared[\\/](languages|hashtags)\.ts$/.test(id) ||
            /[\\/]client[\\/]src[\\/]lib[\\/](postVisibility|quotePolicy|replyPolicy|languagePreferences)\.ts$/.test(
              id,
            )
          ) {
            return 'post-policies';
          }
          if (
            /[\\/]client[\\/]src[\\/]components[\\/]ui[\\/](button|input|banner)\.tsx$/.test(
              id,
            )
          ) {
            return 'ui-primitives';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
