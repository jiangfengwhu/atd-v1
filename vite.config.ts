import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import {
  PUBLIC_ROUTE_PRELOAD_MANIFEST_FILE,
  type PublicRouteModulePreloadCandidate,
  selectPublicRouteModulePreloadHrefs,
} from './shared/public-route-preload';

const EXCLUDED_PUBLIC_PRELOAD_PREFIXES = [
  'vendor-react-',
  'vendor-radix-',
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
  'MuteOptionsDialog-',
  'PostEditHistoryDialog-',
  'PostEditorForm-',
  'PostInteractionsDialog-',
  'ReportDialog-',
  'AddToListDialog-',
  'FeaturedTagsManager-',
  'ProfileQrShareDialog-',
];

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
        manualChunks(id) {
          if (
            /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)
          ) {
            return 'vendor-react';
          }
          if (/[\\/]node_modules[\\/]@radix-ui[\\/]/.test(id)) {
            return 'vendor-radix';
          }
          if (/[\\/]node_modules[\\/]lucide-react[\\/]/.test(id)) {
            return 'vendor-icons';
          }
          if (
            /[\\/]shared[\\/](languages|hashtags)\.ts$/.test(id) ||
            /[\\/]client[\\/]src[\\/]lib[\\/](postVisibility|quotePolicy|replyPolicy)\.ts$/.test(
              id,
            )
          ) {
            return 'post-policies';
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
