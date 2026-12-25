import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distClientDir = path.join(rootDir, 'dist', 'client');
const assetsDir = path.join(distClientDir, 'assets');
const indexHtmlPath = path.join(distClientDir, 'index.html');

const ENTRY_MAX_RAW_BYTES = 15 * 1024;
const ENTRY_MAX_GZIP_BYTES = 6 * 1024;
const COMMUNITY_PAGE_MAX_RAW_BYTES = 190 * 1024;
const COMMUNITY_PAGE_MAX_GZIP_BYTES = 52 * 1024;

const LAZY_COMMUNITY_CHUNK_PREFIXES = [
  'DiscoverSidebar-',
  'FeedFilterPanel-',
  'TopicContextBanner-',
  'MobileTopicsBar-',
  'PostPollCard-',
  'RepostMenu-',
  'SafetyActionMenu-',
  'SharePostMenu-',
  'UserHoverCard-',
];

const LAZY_POST_DETAIL_CHUNK_PREFIXES = [
  'ConfirmDialog-',
  'MuteOptionsDialog-',
  'PostEditHistoryDialog-',
  'PostEditorForm-',
  'PostInteractionsDialog-',
  'PostPollCard-',
  'ReportDialog-',
  'RepostMenu-',
  'SafetyActionMenu-',
  'SharePostMenu-',
];

const LAZY_PROFILE_VIEW_CHUNK_PREFIXES = [
  'AddToListDialog-',
  'ConfirmDialog-',
  'FeaturedTagsManager-',
  'MuteOptionsDialog-',
  'ReportDialog-',
  'SafetyActionMenu-',
  'UserHoverCard-',
];

const FORBIDDEN_IN_ENTRY = [
  'react-easy-crop',
  'reactEasyCrop',
  'croppedAreaPixels',
  '已确认收到你的反馈',
  '管理后台',
  'getAdminSettings',
  'adminGetSettings',
  '/api/admin/settings',
  '/api/admin/posts',
  '/api/admin/reports',
  '/api/admin/feedback-tickets',
  '/api/admin/trends/',
];

const FORBIDDEN_IN_ENTRY_ONLY = [
  'conflictingClassGroups',
  'lucide-',
  'WifiOff',
  'RefreshCw',
  'RotateCcw',
  'TriangleAlert',
  'class-variance-authority',
  'tailwind-merge',
  'app-toast',
  'CircleAlert',
  'CircleCheck',
];

const REQUIRED_CHUNK_PREFIXES = [
  'vendor-react-',
  'vendor-radix-',
  'AdminPage-',
  'CommunityPage-',
  'toast-viewport-',
  'ImageCropDialog-',
  'ImageLightboxDialog-',
  'PostComposer-',
  'BookmarksView-',
  'NotificationsView-',
  'MessagesView-',
  'ProfileView-',
  'PostDetailView-',
  'AuthDialog-',
  'ComposeDialog-',
  'ShareViaDmDialog-',
  'ProfileDialog-',
  'MobileAccountDialog-',
  'MobileDiscoverDrawer-',
  'MuteOptionsDialog-',
  'ReportDialog-',
  'ErrorBoundaryFallback-',
  'NetworkStatusBannerView-',
  'adminApi-',
  ...LAZY_COMMUNITY_CHUNK_PREFIXES,
  ...LAZY_POST_DETAIL_CHUNK_PREFIXES,
  ...LAZY_PROFILE_VIEW_CHUNK_PREFIXES,
];

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(2)} kB`;
}

function getChunkStats(filePath) {
  const buf = fs.readFileSync(filePath);
  const gzipBytes = zlib.gzipSync(buf, { level: 9 }).length;
  return {
    content: buf.toString('utf8'),
    rawBytes: buf.length,
    gzipBytes,
  };
}

function fail(message) {
  console.error(`[verify-bundle] FAILED: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(indexHtmlPath) || !fs.existsSync(assetsDir)) {
  fail('dist/client build output not found. Run `npm run build:client` first.');
}

const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
const entryMatch = indexHtml.match(
  /<script\b[^>]*type="module"[^>]*src="\/assets\/([^"]+\.js)"/i,
);
if (!entryMatch) {
  fail('Could not locate entry module script in dist/client/index.html.');
}

const entryFileName = entryMatch[1];
const entryPath = path.join(assetsDir, entryFileName);
if (!fs.existsSync(entryPath)) {
  fail(`Entry chunk ${entryFileName} does not exist in dist/client/assets.`);
}

const assetFiles = fs
  .readdirSync(assetsDir)
  .filter((name) => name.endsWith('.js'));

const entryStats = getChunkStats(entryPath);
if (entryStats.rawBytes > ENTRY_MAX_RAW_BYTES) {
  fail(
    `Entry chunk ${entryFileName} raw size ${formatKb(entryStats.rawBytes)} exceeds budget ${formatKb(ENTRY_MAX_RAW_BYTES)}.`,
  );
}
if (entryStats.gzipBytes > ENTRY_MAX_GZIP_BYTES) {
  fail(
    `Entry chunk ${entryFileName} gzip size ${formatKb(entryStats.gzipBytes)} exceeds budget ${formatKb(ENTRY_MAX_GZIP_BYTES)}.`,
  );
}

for (const token of [...FORBIDDEN_IN_ENTRY, ...FORBIDDEN_IN_ENTRY_ONLY]) {
  if (entryStats.content.includes(token)) {
    fail(
      `Entry chunk ${entryFileName} must not contain "${token}". Code splitting regression detected.`,
    );
  }
}

const missingPrefixes = REQUIRED_CHUNK_PREFIXES.filter(
  (prefix) => !assetFiles.some((file) => file.startsWith(prefix)),
);
if (missingPrefixes.length > 0) {
  fail(`Missing expected split chunks: ${missingPrefixes.join(', ')}`);
}

const communityFile = assetFiles.find((f) => f.startsWith('CommunityPage-'));
const communityStats = getChunkStats(path.join(assetsDir, communityFile));
if (communityStats.rawBytes > COMMUNITY_PAGE_MAX_RAW_BYTES) {
  fail(
    `CommunityPage chunk ${communityFile} raw size ${formatKb(communityStats.rawBytes)} exceeds budget ${formatKb(COMMUNITY_PAGE_MAX_RAW_BYTES)}.`,
  );
}
if (communityStats.gzipBytes > COMMUNITY_PAGE_MAX_GZIP_BYTES) {
  fail(
    `CommunityPage chunk ${communityFile} gzip size ${formatKb(communityStats.gzipBytes)} exceeds budget ${formatKb(COMMUNITY_PAGE_MAX_GZIP_BYTES)}.`,
  );
}
for (const token of FORBIDDEN_IN_ENTRY) {
  if (communityStats.content.includes(token)) {
    fail(
      `CommunityPage chunk ${communityFile} must not contain "${token}". Code splitting regression detected.`,
    );
  }
}

// Verify static import graph starting from entry and CommunityPage never statically imports vendor-radix or adminApi
const staticImportRe = /import\s*[^"']*from\s*["']\.\/([^"']+)["']/g;
const visitedStaticChunks = new Set();
const staticQueue = [entryFileName, communityFile];
while (staticQueue.length > 0) {
  const current = staticQueue.shift();
  if (!current || visitedStaticChunks.has(current)) continue;
  visitedStaticChunks.add(current);
  const currentPath = path.join(assetsDir, current);
  if (!fs.existsSync(currentPath)) continue;
  const currentStats = getChunkStats(currentPath);
  for (const token of FORBIDDEN_IN_ENTRY) {
    if (currentStats.content.includes(token)) {
      fail(
        `Statically imported chunk ${current} must not contain "${token}". Code splitting regression detected.`,
      );
    }
  }
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. Radix UI must be lazy-loaded on demand.`,
      );
    }
    if (importedFile.startsWith('adminApi-')) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. Admin API must not be loaded on CommunityPage.`,
      );
    }
    if (
      importedFile.startsWith('PostComposer-') ||
      importedFile.startsWith('useMentionAutocomplete-')
    ) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. PostComposer and useMentionAutocomplete must be lazy-loaded on demand.`,
      );
    }
    const matchedLazyPrefix = LAZY_COMMUNITY_CHUNK_PREFIXES.find((prefix) =>
      importedFile.startsWith(prefix),
    );
    if (matchedLazyPrefix) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. ${matchedLazyPrefix.slice(0, -1)} must be lazy-loaded on demand.`,
      );
    }
    if (!visitedStaticChunks.has(importedFile)) {
      staticQueue.push(importedFile);
    }
  }
}

// Verify static import graph starting from PostDetailView never statically imports its 10 lazy-loaded dialogs/menus or vendor-radix
const postDetailFile = assetFiles.find((f) => f.startsWith('PostDetailView-'));
const postDetailStats = getChunkStats(path.join(assetsDir, postDetailFile));
const visitedPostDetailChunks = new Set();
const postDetailQueue = [postDetailFile];
while (postDetailQueue.length > 0) {
  const current = postDetailQueue.shift();
  if (!current || visitedPostDetailChunks.has(current)) continue;
  visitedPostDetailChunks.add(current);
  const currentPath = path.join(assetsDir, current);
  if (!fs.existsSync(currentPath)) continue;
  const currentStats = getChunkStats(currentPath);
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `PostDetailView static graph chunk ${current} statically imports ${importedFile}. Radix UI dialogs must be lazy-loaded on demand.`,
      );
    }
    const matchedLazyPrefix = LAZY_POST_DETAIL_CHUNK_PREFIXES.find((prefix) =>
      importedFile.startsWith(prefix),
    );
    if (matchedLazyPrefix) {
      fail(
        `PostDetailView static graph chunk ${current} statically imports ${importedFile}. ${matchedLazyPrefix.slice(0, -1)} must be lazy-loaded on demand.`,
      );
    }
    if (!visitedPostDetailChunks.has(importedFile)) {
      postDetailQueue.push(importedFile);
    }
  }
}

// Verify static import graph starting from ProfileView never statically imports UserHoverCard or its 6 lazy-loaded dialogs/menus
const profileViewFile = assetFiles.find((f) => f.startsWith('ProfileView-'));
const profileViewStats = getChunkStats(path.join(assetsDir, profileViewFile));
const visitedProfileViewChunks = new Set();
const profileViewQueue = [profileViewFile];
while (profileViewQueue.length > 0) {
  const current = profileViewQueue.shift();
  if (!current || visitedProfileViewChunks.has(current)) continue;
  visitedProfileViewChunks.add(current);
  const currentPath = path.join(assetsDir, current);
  if (!fs.existsSync(currentPath)) continue;
  const currentStats = getChunkStats(currentPath);
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    const matchedLazyPrefix = LAZY_PROFILE_VIEW_CHUNK_PREFIXES.find((prefix) =>
      importedFile.startsWith(prefix),
    );
    if (matchedLazyPrefix) {
      fail(
        `ProfileView static graph chunk ${current} statically imports ${importedFile}. ${matchedLazyPrefix.slice(0, -1)} must be lazy-loaded on demand.`,
      );
    }
    if (!visitedProfileViewChunks.has(importedFile)) {
      profileViewQueue.push(importedFile);
    }
  }
}

const postInteractionsFile = assetFiles.find((f) =>
  f.startsWith('PostInteractionsDialog-'),
);
const postInteractionsStats = getChunkStats(
  path.join(assetsDir, postInteractionsFile),
);

const vendorReactFile = assetFiles.find((f) => f.startsWith('vendor-react-'));
const vendorReactStats = getChunkStats(path.join(assetsDir, vendorReactFile));
if (
  vendorReactStats.content.includes('react-easy-crop') ||
  vendorReactStats.content.includes('reactEasyCrop')
) {
  fail(
    `Vendor chunk ${vendorReactFile} must not contain react-easy-crop. Check manualChunks matcher in vite.config.ts.`,
  );
}

const vendorRadixFile = assetFiles.find((f) => f.startsWith('vendor-radix-'));
const vendorRadixStats = getChunkStats(path.join(assetsDir, vendorRadixFile));

const adminFile = assetFiles.find((f) => f.startsWith('AdminPage-'));
const adminStats = getChunkStats(path.join(assetsDir, adminFile));

const cropFile = assetFiles.find((f) => f.startsWith('ImageCropDialog-'));
const cropStats = getChunkStats(path.join(assetsDir, cropFile));

console.log('[verify-bundle] PASSED');
console.log(
  `  entry (${entryFileName}): ${formatKb(entryStats.rawBytes)} raw | ${formatKb(entryStats.gzipBytes)} gzip (budget <= ${formatKb(ENTRY_MAX_RAW_BYTES)} raw / ${formatKb(ENTRY_MAX_GZIP_BYTES)} gzip)`,
);
console.log(
  `  vendor-react (${vendorReactFile}): ${formatKb(vendorReactStats.rawBytes)} raw | ${formatKb(vendorReactStats.gzipBytes)} gzip`,
);
console.log(
  `  vendor-radix (${vendorRadixFile}): ${formatKb(vendorRadixStats.rawBytes)} raw | ${formatKb(vendorRadixStats.gzipBytes)} gzip`,
);
console.log(
  `  CommunityPage (${communityFile}): ${formatKb(communityStats.rawBytes)} raw | ${formatKb(communityStats.gzipBytes)} gzip (budget <= ${formatKb(COMMUNITY_PAGE_MAX_RAW_BYTES)} raw / ${formatKb(COMMUNITY_PAGE_MAX_GZIP_BYTES)} gzip)`,
);
console.log(
  `  PostDetailView (${postDetailFile}): ${formatKb(postDetailStats.rawBytes)} raw | ${formatKb(postDetailStats.gzipBytes)} gzip`,
);
console.log(
  `  ProfileView (${profileViewFile}): ${formatKb(profileViewStats.rawBytes)} raw | ${formatKb(profileViewStats.gzipBytes)} gzip`,
);
console.log(
  `  PostInteractionsDialog (${postInteractionsFile}): ${formatKb(postInteractionsStats.rawBytes)} raw | ${formatKb(postInteractionsStats.gzipBytes)} gzip`,
);
console.log(
  `  AdminPage (${adminFile}): ${formatKb(adminStats.rawBytes)} raw | ${formatKb(adminStats.gzipBytes)} gzip`,
);
console.log(
  `  ImageCropDialog (${cropFile}): ${formatKb(cropStats.rawBytes)} raw | ${formatKb(cropStats.gzipBytes)} gzip`,
);
console.log(`  total JS chunks: ${assetFiles.length}`);
