import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distClientDir = path.join(rootDir, 'dist', 'client');
const assetsDir = path.join(distClientDir, 'assets');
const indexHtmlPath = path.join(distClientDir, 'index.html');
const publicRoutePreloadManifestPath = path.join(
  distClientDir,
  'public-route-preload.json',
);
const MAX_PUBLIC_ROUTE_MODULEPRELOADS = 10;
const PUBLIC_ROUTE_PRELOAD_HREF_RE = /^\/assets\/[A-Za-z0-9._-]+\.js$/;
const LUCIDE_MICRO_CHUNK_MAX_RAW_BYTES = 1.2 * 1024;
const LUCIDE_LICENSE_MARKER = '@license lucide-react';

const ENTRY_MAX_RAW_BYTES = 25 * 1024;
const ENTRY_MAX_GZIP_BYTES = 16 * 1024;
const INITIAL_PRELOAD_MAX_RAW_BYTES = 175 * 1024;
const INITIAL_PRELOAD_MAX_GZIP_BYTES = 65 * 1024;
const POST_COMPOSER_MAX_RAW_BYTES = 80 * 1024;
const POST_COMPOSER_MAX_GZIP_BYTES = 25 * 1024;
const POST_COMPOSER_MAX_DIRECT_IMPORTS = 18;

const LAZY_POST_COMPOSER_CHUNK_PREFIXES = [
  'ComposerPollEditor-',
  'ComposerDraftsPanel-',
  'ComposerMediaSection-',
  'ComposerAutocompleteController-',
  'ComposerSecondaryPanels-',
  'ComposerPublishSettingsPopover-',
  'composerSubmit-',
];

const FORBIDDEN_POST_COMPOSER_STATIC_PREFIXES = [
  'api-',
  'adminApi-',
  'draftCloudSync-',
  'draftsApi-',
  'scheduledPostsApi-',
  'scheduledPosts-',
  'ScheduledPostsDialog-',
  'useMediaUploadQueue-',
  'mediaUploadQueue-',
  'PostImageQueueSection-',
  'useDualAutocompleteTriggers-',
  'useMentionAutocomplete-',
  'ImageCropDialog-',
  'ImageFocalPointDialog-',
  'UserHoverCard-',
  'userHoverCardCache-',
  'vendor-radix-',
  ...LAZY_POST_COMPOSER_CHUNK_PREFIXES,
];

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
  'ProfileEndorsedAccountsDialog-',
  'ProfileFeaturedTagsDialog-',
  'ProfileFollowsDialog-',
  'ProfileQrShareDialog-',
  'ReportDialog-',
  'SafetyActionMenu-',
  'UserHoverCard-',
];

const FORBIDDEN_ROUTE_DOMAIN_API_PREFIXES = [
  'api-',
  'draftsApi-',
  'scheduledPostsApi-',
  'webPushApi-',
];

const FORBIDDEN_ROUTE_DOMAIN_API_TOKENS = [
  '/api/drafts',
  '/api/scheduled-posts',
  '/api/push/subscription',
  '/api/moderation-lists',
];

const FORBIDDEN_NON_DM_ROUTE_API_TOKENS = [
  ...FORBIDDEN_ROUTE_DOMAIN_API_TOKENS,
  '/api/messages',
];

const FORBIDDEN_NON_INITIAL_API_TOKENS = [
  '/api/admin/settings',
  '/api/admin/posts',
  '/api/admin/reports',
  '/api/admin/feedback-tickets',
  '/api/admin/trends/',
  '/api/messages',
  '/api/drafts',
  '/api/moderation-lists',
  '/api/push/subscription',
  '/api/scheduled-posts',
];

const FORBIDDEN_IN_ENTRY = [
  'react-easy-crop',
  'reactEasyCrop',
  'croppedAreaPixels',
  '已确认收到你的反馈',
  '管理后台',
  'getAdminSettings',
  'adminGetSettings',
  ...FORBIDDEN_NON_INITIAL_API_TOKENS,
  'app-toast',
  'WifiOff',
];

const LAZY_NOTIFICATIONS_VIEW_CHUNK_PREFIXES = [
  'ConfirmDialog-',
  'NotificationPreferencesDialog-',
  'webPush-',
];

const LAZY_MESSAGES_VIEW_CHUNK_PREFIXES = [
  'ConfirmDialog-',
  'NewDmDialog-',
  'ReportDialog-',
  'SafetyActionMenu-',
];

const REQUIRED_CHUNK_PREFIXES = [
  'vendor-react-',
  'vendor-radix-',
  'icons-core-',
  'icons-deferred-',
  'CommunityPage-',
  'AdminPage-',
  'SettingsPage-',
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
  ...LAZY_NOTIFICATIONS_VIEW_CHUNK_PREFIXES,
  ...LAZY_MESSAGES_VIEW_CHUNK_PREFIXES,
  ...LAZY_POST_COMPOSER_CHUNK_PREFIXES,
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

for (const token of FORBIDDEN_IN_ENTRY) {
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

const forbiddenAggregateApiChunks = assetFiles.filter((file) =>
  file.startsWith('api-'),
);
if (forbiddenAggregateApiChunks.length > 0) {
  fail(
    `Aggregate runtime API barrel chunk(s) must not be emitted: ${forbiddenAggregateApiChunks.join(', ')}. Import directly from domain API modules instead.`,
  );
}

const forbiddenVendorIconsChunks = assetFiles.filter((file) =>
  file.startsWith('vendor-icons-'),
);
if (forbiddenVendorIconsChunks.length > 0) {
  fail(
    `Global monolithic vendor-icons chunk must not be emitted: ${forbiddenVendorIconsChunks.join(', ')}. Keep first-screen icons split from deferred icons.`,
  );
}

// Verify initial HTML preload scripts (<script type="module"> + <link rel="modulepreload">) stay within budget
const preloadLinkRe =
  /<link\b[^>]*rel="modulepreload"[^>]*href="\/assets\/([^"]+\.js)"/gi;
const initialPreloadFiles = [entryFileName];
for (const match of indexHtml.matchAll(preloadLinkRe)) {
  const preloadedFile = match[1];
  if (!initialPreloadFiles.includes(preloadedFile)) {
    initialPreloadFiles.push(preloadedFile);
  }
}

const forbiddenPreloadPrefixes = [
  'CommunityPage-',
  'AdminPage-',
  'SettingsPage-',
  'vendor-radix-',
  'vendor-icons-',
  'icons-core-',
  'icons-deferred-',
  'adminApi-',
  'userHoverCardCache-',
  'post-policies-',
];
let initialPreloadRawBytes = 0;
let initialPreloadGzipBytes = 0;
for (const file of initialPreloadFiles) {
  const matchedForbidden = forbiddenPreloadPrefixes.find((prefix) =>
    file.startsWith(prefix),
  );
  if (matchedForbidden) {
    fail(
      `dist/client/index.html must not preload ${file}. Keep route and domain chunks lazy-loaded.`,
    );
  }
  const filePath = path.join(assetsDir, file);
  if (!fs.existsSync(filePath)) {
    fail(`Preloaded chunk ${file} referenced in index.html does not exist.`);
  }
  const stats = getChunkStats(filePath);
  initialPreloadRawBytes += stats.rawBytes;
  initialPreloadGzipBytes += stats.gzipBytes;
}
if (initialPreloadRawBytes > INITIAL_PRELOAD_MAX_RAW_BYTES) {
  fail(
    `Initial index.html preloaded JS raw size ${formatKb(initialPreloadRawBytes)} (${initialPreloadFiles.join(', ')}) exceeds budget ${formatKb(INITIAL_PRELOAD_MAX_RAW_BYTES)}.`,
  );
}
if (initialPreloadGzipBytes > INITIAL_PRELOAD_MAX_GZIP_BYTES) {
  fail(
    `Initial index.html preloaded JS gzip size ${formatKb(initialPreloadGzipBytes)} (${initialPreloadFiles.join(', ')}) exceeds budget ${formatKb(INITIAL_PRELOAD_MAX_GZIP_BYTES)}.`,
  );
}

// Verify static import graph starting from entry never statically imports CommunityPage, userHoverCardCache, vendor-radix, adminApi, AdminPage, SettingsPage, or lazy Community chunks
const staticImportRe = /import\s*[^"']*from\s*["']\.\/([^"']+)["']/g;
const visitedStaticChunks = new Set();
const staticQueue = [entryFileName];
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
    if (
      importedFile.startsWith('CommunityPage-') ||
      importedFile.startsWith('userHoverCardCache-')
    ) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. CommunityPage and userHoverCardCache must not be statically bundled into the entry graph.`,
      );
    }
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. Radix UI must be lazy-loaded on demand.`,
      );
    }
    if (
      importedFile.startsWith('vendor-icons-') ||
      importedFile.startsWith('icons-core-') ||
      importedFile.startsWith('icons-deferred-')
    ) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. lucide-react icons must not be statically bundled into the entry graph.`,
      );
    }
    if (
      importedFile.startsWith('adminApi-') ||
      importedFile.startsWith('AdminPage-') ||
      importedFile.startsWith('SettingsPage-')
    ) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. Admin/Settings routes and Admin API must remain lazy-loaded.`,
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
    if (importedFile.startsWith('post-policies-')) {
      fail(
        `Initial load chunk ${current} statically imports ${importedFile}. Post policy modules must not be statically bundled into the entry graph.`,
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

// Verify static import graph starting from CommunityPage never statically imports vendor-radix, adminApi, AdminPage, SettingsPage, PostComposer, lazy Community chunks, or non-initial domain APIs
const communityPageFile = assetFiles.find((f) =>
  f.startsWith('CommunityPage-'),
);
const communityPageStats = getChunkStats(
  path.join(assetsDir, communityPageFile),
);
const visitedCommunityChunks = new Set();
const communityQueue = [communityPageFile];
while (communityQueue.length > 0) {
  const current = communityQueue.shift();
  if (!current || visitedCommunityChunks.has(current)) continue;
  visitedCommunityChunks.add(current);
  const currentPath = path.join(assetsDir, current);
  if (!fs.existsSync(currentPath)) continue;
  const currentStats = getChunkStats(currentPath);
  for (const token of FORBIDDEN_NON_INITIAL_API_TOKENS) {
    if (currentStats.content.includes(token)) {
      fail(
        `CommunityPage static graph chunk ${current} must not contain non-initial API marker "${token}".`,
      );
    }
  }
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `CommunityPage static graph chunk ${current} statically imports ${importedFile}. Radix UI must be lazy-loaded on demand.`,
      );
    }
    if (
      importedFile.startsWith('vendor-icons-') ||
      importedFile.startsWith('icons-deferred-')
    ) {
      fail(
        `CommunityPage static graph chunk ${current} statically imports ${importedFile}. Non-first-screen lucide icons must remain deferred.`,
      );
    }
    if (
      importedFile.startsWith('adminApi-') ||
      importedFile.startsWith('AdminPage-') ||
      importedFile.startsWith('SettingsPage-')
    ) {
      fail(
        `CommunityPage static graph chunk ${current} statically imports ${importedFile}. Admin/Settings routes and Admin API must remain lazy-loaded.`,
      );
    }
    if (
      importedFile.startsWith('PostComposer-') ||
      importedFile.startsWith('useMentionAutocomplete-')
    ) {
      fail(
        `CommunityPage static graph chunk ${current} statically imports ${importedFile}. PostComposer and useMentionAutocomplete must be lazy-loaded on demand.`,
      );
    }
    const matchedLazyPrefix = LAZY_COMMUNITY_CHUNK_PREFIXES.find((prefix) =>
      importedFile.startsWith(prefix),
    );
    if (matchedLazyPrefix) {
      fail(
        `CommunityPage static graph chunk ${current} statically imports ${importedFile}. ${matchedLazyPrefix.slice(0, -1)} must be lazy-loaded on demand.`,
      );
    }
    if (!visitedCommunityChunks.has(importedFile)) {
      communityQueue.push(importedFile);
    }
  }
}

// Verify static import graph starting from PostDetailView never statically imports its 10 lazy-loaded dialogs/menus, vendor-radix, or unrelated domain APIs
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
  for (const token of FORBIDDEN_NON_DM_ROUTE_API_TOKENS) {
    if (currentStats.content.includes(token)) {
      fail(
        `PostDetailView static graph chunk ${current} must not contain unrelated domain API marker "${token}".`,
      );
    }
  }
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `PostDetailView static graph chunk ${current} statically imports ${importedFile}. Radix UI dialogs must be lazy-loaded on demand.`,
      );
    }
    const matchedForbiddenApi = FORBIDDEN_ROUTE_DOMAIN_API_PREFIXES.find(
      (prefix) => importedFile.startsWith(prefix),
    );
    if (matchedForbiddenApi) {
      fail(
        `PostDetailView static graph chunk ${current} statically imports ${importedFile}. Unrelated domain API ${matchedForbiddenApi.slice(0, -1)} must not be statically imported.`,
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

// Verify static import graph starting from ProfileView never statically imports vendor-radix, dialog, UserHoverCard, its lazy-loaded dialogs/menus, or unrelated domain APIs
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
  for (const token of FORBIDDEN_NON_DM_ROUTE_API_TOKENS) {
    if (currentStats.content.includes(token)) {
      fail(
        `ProfileView static graph chunk ${current} must not contain unrelated domain API marker "${token}".`,
      );
    }
  }
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `ProfileView static graph chunk ${current} statically imports ${importedFile}. Radix UI must be lazy-loaded on demand.`,
      );
    }
    if (importedFile.startsWith('dialog-')) {
      fail(
        `ProfileView static graph chunk ${current} statically imports ${importedFile}. Dialog shell must be lazy-loaded on demand.`,
      );
    }
    const matchedForbiddenApi = FORBIDDEN_ROUTE_DOMAIN_API_PREFIXES.find(
      (prefix) => importedFile.startsWith(prefix),
    );
    if (matchedForbiddenApi) {
      fail(
        `ProfileView static graph chunk ${current} statically imports ${importedFile}. Unrelated domain API ${matchedForbiddenApi.slice(0, -1)} must not be statically imported.`,
      );
    }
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

// Verify static import graph starting from NotificationsView never statically imports vendor-radix, dialog, lazy dialogs, webPush, or unrelated domain APIs
const notificationsViewFile = assetFiles.find((f) =>
  f.startsWith('NotificationsView-'),
);
const notificationsViewStats = getChunkStats(
  path.join(assetsDir, notificationsViewFile),
);
const visitedNotificationsViewChunks = new Set();
const notificationsViewQueue = [notificationsViewFile];
while (notificationsViewQueue.length > 0) {
  const current = notificationsViewQueue.shift();
  if (!current || visitedNotificationsViewChunks.has(current)) continue;
  visitedNotificationsViewChunks.add(current);
  const currentPath = path.join(assetsDir, current);
  if (!fs.existsSync(currentPath)) continue;
  const currentStats = getChunkStats(currentPath);
  for (const token of FORBIDDEN_NON_DM_ROUTE_API_TOKENS) {
    if (currentStats.content.includes(token)) {
      fail(
        `NotificationsView static graph chunk ${current} must not contain unrelated domain API marker "${token}".`,
      );
    }
  }
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `NotificationsView static graph chunk ${current} statically imports ${importedFile}. Radix UI must be lazy-loaded on demand.`,
      );
    }
    if (importedFile.startsWith('dialog-')) {
      fail(
        `NotificationsView static graph chunk ${current} statically imports ${importedFile}. Dialog shell must be lazy-loaded on demand.`,
      );
    }
    const matchedForbiddenApi = FORBIDDEN_ROUTE_DOMAIN_API_PREFIXES.find(
      (prefix) => importedFile.startsWith(prefix),
    );
    if (matchedForbiddenApi) {
      fail(
        `NotificationsView static graph chunk ${current} statically imports ${importedFile}. Unrelated domain API ${matchedForbiddenApi.slice(0, -1)} must not be statically imported.`,
      );
    }
    const matchedLazyPrefix = LAZY_NOTIFICATIONS_VIEW_CHUNK_PREFIXES.find(
      (prefix) => importedFile.startsWith(prefix),
    );
    if (matchedLazyPrefix) {
      fail(
        `NotificationsView static graph chunk ${current} statically imports ${importedFile}. ${matchedLazyPrefix.slice(0, -1)} must be lazy-loaded on demand.`,
      );
    }
    if (!visitedNotificationsViewChunks.has(importedFile)) {
      notificationsViewQueue.push(importedFile);
    }
  }
}

// Verify static import graph starting from MessagesView never statically imports vendor-radix, dialog, lazy dialogs/menus, aggregate api, or unrelated domain APIs
const messagesViewFile = assetFiles.find((f) => f.startsWith('MessagesView-'));
const messagesViewStats = getChunkStats(path.join(assetsDir, messagesViewFile));
const visitedMessagesViewChunks = new Set();
const messagesViewQueue = [messagesViewFile];
while (messagesViewQueue.length > 0) {
  const current = messagesViewQueue.shift();
  if (!current || visitedMessagesViewChunks.has(current)) continue;
  visitedMessagesViewChunks.add(current);
  const currentPath = path.join(assetsDir, current);
  if (!fs.existsSync(currentPath)) continue;
  const currentStats = getChunkStats(currentPath);
  for (const token of FORBIDDEN_ROUTE_DOMAIN_API_TOKENS) {
    if (currentStats.content.includes(token)) {
      fail(
        `MessagesView static graph chunk ${current} must not contain unrelated domain API marker "${token}".`,
      );
    }
  }
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    if (importedFile.startsWith('vendor-radix-')) {
      fail(
        `MessagesView static graph chunk ${current} statically imports ${importedFile}. Radix UI must be lazy-loaded on demand.`,
      );
    }
    if (importedFile.startsWith('dialog-')) {
      fail(
        `MessagesView static graph chunk ${current} statically imports ${importedFile}. Dialog shell must be lazy-loaded on demand.`,
      );
    }
    const matchedForbiddenApi = FORBIDDEN_ROUTE_DOMAIN_API_PREFIXES.find(
      (prefix) => importedFile.startsWith(prefix),
    );
    if (matchedForbiddenApi) {
      fail(
        `MessagesView static graph chunk ${current} statically imports ${importedFile}. Unrelated domain API ${matchedForbiddenApi.slice(0, -1)} must not be statically imported.`,
      );
    }
    const matchedLazyPrefix = LAZY_MESSAGES_VIEW_CHUNK_PREFIXES.find((prefix) =>
      importedFile.startsWith(prefix),
    );
    if (matchedLazyPrefix) {
      fail(
        `MessagesView static graph chunk ${current} statically imports ${importedFile}. ${matchedLazyPrefix.slice(0, -1)} must be lazy-loaded on demand.`,
      );
    }
    if (!visitedMessagesViewChunks.has(importedFile)) {
      messagesViewQueue.push(importedFile);
    }
  }
}

const postComposerFile = assetFiles.find((f) => f.startsWith('PostComposer-'));
const postComposerStats = getChunkStats(path.join(assetsDir, postComposerFile));
if (postComposerStats.rawBytes > POST_COMPOSER_MAX_RAW_BYTES) {
  fail(
    `PostComposer chunk ${postComposerFile} raw size ${formatKb(postComposerStats.rawBytes)} exceeds budget ${formatKb(POST_COMPOSER_MAX_RAW_BYTES)}.`,
  );
}
if (postComposerStats.gzipBytes > POST_COMPOSER_MAX_GZIP_BYTES) {
  fail(
    `PostComposer chunk ${postComposerFile} gzip size ${formatKb(postComposerStats.gzipBytes)} exceeds budget ${formatKb(POST_COMPOSER_MAX_GZIP_BYTES)}.`,
  );
}
const postComposerDirectImports = [
  ...postComposerStats.content.matchAll(staticImportRe),
].map((m) => m[1]);
if (postComposerDirectImports.length > POST_COMPOSER_MAX_DIRECT_IMPORTS) {
  fail(
    `PostComposer chunk ${postComposerFile} has ${postComposerDirectImports.length} direct static imports, exceeding budget ${POST_COMPOSER_MAX_DIRECT_IMPORTS}.`,
  );
}
const visitedPostComposerChunks = new Set();
const postComposerQueue = [postComposerFile];
while (postComposerQueue.length > 0) {
  const current = postComposerQueue.shift();
  if (!current || visitedPostComposerChunks.has(current)) continue;
  visitedPostComposerChunks.add(current);
  const currentPath = path.join(assetsDir, current);
  if (!fs.existsSync(currentPath)) continue;
  const currentStats = getChunkStats(currentPath);
  for (const token of FORBIDDEN_NON_INITIAL_API_TOKENS) {
    if (currentStats.content.includes(token)) {
      fail(
        `PostComposer static graph chunk ${current} must not contain non-initial API marker "${token}".`,
      );
    }
  }
  for (const match of currentStats.content.matchAll(staticImportRe)) {
    const importedFile = match[1];
    const matchedForbidden = FORBIDDEN_POST_COMPOSER_STATIC_PREFIXES.find(
      (prefix) => importedFile.startsWith(prefix),
    );
    if (matchedForbidden) {
      fail(
        `PostComposer static graph chunk ${current} statically imports ${importedFile}. ${matchedForbidden.slice(0, -1)} must remain lazy-loaded on demand.`,
      );
    }
    if (!visitedPostComposerChunks.has(importedFile)) {
      postComposerQueue.push(importedFile);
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

const iconsCoreFile = assetFiles.find((f) => f.startsWith('icons-core-'));
const iconsCoreStats = getChunkStats(path.join(assetsDir, iconsCoreFile));

const iconsDeferredFile = assetFiles.find((f) =>
  f.startsWith('icons-deferred-'),
);
const iconsDeferredStats = getChunkStats(
  path.join(assetsDir, iconsDeferredFile),
);

const lucideMicroChunks = [];
for (const file of assetFiles) {
  const stats = getChunkStats(path.join(assetsDir, file));
  if (
    stats.rawBytes < LUCIDE_MICRO_CHUNK_MAX_RAW_BYTES &&
    stats.content.includes(LUCIDE_LICENSE_MARKER)
  ) {
    lucideMicroChunks.push(`${file} (${formatKb(stats.rawBytes)})`);
  }
}
if (lucideMicroChunks.length > 0) {
  fail(
    `Found ${lucideMicroChunks.length} lucide-react micro-chunk(s) smaller than ${formatKb(LUCIDE_MICRO_CHUNK_MAX_RAW_BYTES)}: ${lucideMicroChunks.slice(0, 10).join(', ')}`,
  );
}

const adminFile = assetFiles.find((f) => f.startsWith('AdminPage-'));
const adminStats = getChunkStats(path.join(assetsDir, adminFile));

const settingsFile = assetFiles.find((f) => f.startsWith('SettingsPage-'));
const settingsStats = getChunkStats(path.join(assetsDir, settingsFile));

const cropFile = assetFiles.find((f) => f.startsWith('ImageCropDialog-'));
const cropStats = getChunkStats(path.join(assetsDir, cropFile));

// Verify public-route-preload.json manifest exists and contains only real, non-forbidden static assets for CommunityPage
if (!fs.existsSync(publicRoutePreloadManifestPath)) {
  fail(
    'Public route preload manifest dist/client/public-route-preload.json is missing.',
  );
}

let preloadManifest;
try {
  preloadManifest = JSON.parse(
    fs.readFileSync(publicRoutePreloadManifestPath, 'utf8'),
  );
} catch (err) {
  fail(
    `Public route preload manifest is not valid JSON: ${err instanceof Error ? err.message : String(err)}`,
  );
}

if (
  !preloadManifest ||
  typeof preloadManifest !== 'object' ||
  Array.isArray(preloadManifest) ||
  !Array.isArray(preloadManifest.community) ||
  preloadManifest.community.length === 0
) {
  fail(
    'Public route preload manifest must export a non-empty "community" array.',
  );
}

if (preloadManifest.community.length > MAX_PUBLIC_ROUTE_MODULEPRELOADS) {
  fail(
    `Public route preload manifest has ${preloadManifest.community.length} entries, exceeding max ${MAX_PUBLIC_ROUTE_MODULEPRELOADS}.`,
  );
}

const forbiddenManifestPrefixes = [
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
  ...LAZY_COMMUNITY_CHUNK_PREFIXES,
  ...LAZY_POST_DETAIL_CHUNK_PREFIXES,
  ...LAZY_PROFILE_VIEW_CHUNK_PREFIXES,
  ...LAZY_NOTIFICATIONS_VIEW_CHUNK_PREFIXES,
  ...LAZY_MESSAGES_VIEW_CHUNK_PREFIXES,
  ...LAZY_POST_COMPOSER_CHUNK_PREFIXES,
];
const initialPreloadFileSet = new Set(initialPreloadFiles);
const seenManifestHrefs = new Set();
let hasCommunityEntryInManifest = false;
let hasIconsCoreInManifest = false;

for (const href of preloadManifest.community) {
  if (
    typeof href !== 'string' ||
    !PUBLIC_ROUTE_PRELOAD_HREF_RE.test(href) ||
    href.includes('..')
  ) {
    fail(
      `Public route preload manifest contains invalid href "${String(href)}". Expected same-origin /assets/*.js path.`,
    );
  }
  if (seenManifestHrefs.has(href)) {
    fail(`Public route preload manifest contains duplicate href "${href}".`);
  }
  seenManifestHrefs.add(href);

  const fileName = href.slice('/assets/'.length);
  if (fileName === communityPageFile) {
    hasCommunityEntryInManifest = true;
  }
  if (fileName === iconsCoreFile) {
    hasIconsCoreInManifest = true;
  }
  if (initialPreloadFileSet.has(fileName)) {
    fail(
      `Public route preload manifest must not duplicate initial index.html preload "${href}".`,
    );
  }
  const matchedForbidden = forbiddenManifestPrefixes.find((prefix) =>
    fileName.startsWith(prefix),
  );
  if (matchedForbidden) {
    fail(
      `Public route preload manifest must not include forbidden/lazy chunk "${href}".`,
    );
  }
  if (!fs.existsSync(path.join(assetsDir, fileName))) {
    fail(
      `Public route preload manifest references missing build asset "${href}".`,
    );
  }
}

if (!hasCommunityEntryInManifest) {
  fail(
    `Public route preload manifest must include current CommunityPage chunk "/assets/${communityPageFile}".`,
  );
}
if (!hasIconsCoreInManifest) {
  fail(
    `Public route preload manifest must include current icons-core chunk "/assets/${iconsCoreFile}".`,
  );
}

console.log('[verify-bundle] PASSED');
console.log(
  `  entry (${entryFileName}): ${formatKb(entryStats.rawBytes)} raw | ${formatKb(entryStats.gzipBytes)} gzip (budget <= ${formatKb(ENTRY_MAX_RAW_BYTES)} raw / ${formatKb(ENTRY_MAX_GZIP_BYTES)} gzip)`,
);
console.log(
  `  initial preload (${initialPreloadFiles.join(', ')}): ${formatKb(initialPreloadRawBytes)} raw | ${formatKb(initialPreloadGzipBytes)} gzip (budget <= ${formatKb(INITIAL_PRELOAD_MAX_RAW_BYTES)} raw / ${formatKb(INITIAL_PRELOAD_MAX_GZIP_BYTES)} gzip)`,
);
console.log(
  `  CommunityPage (${communityPageFile}): ${formatKb(communityPageStats.rawBytes)} raw | ${formatKb(communityPageStats.gzipBytes)} gzip`,
);
console.log(
  `  vendor-react (${vendorReactFile}): ${formatKb(vendorReactStats.rawBytes)} raw | ${formatKb(vendorReactStats.gzipBytes)} gzip`,
);
console.log(
  `  vendor-radix (${vendorRadixFile}): ${formatKb(vendorRadixStats.rawBytes)} raw | ${formatKb(vendorRadixStats.gzipBytes)} gzip`,
);
console.log(
  `  icons-core (${iconsCoreFile}): ${formatKb(iconsCoreStats.rawBytes)} raw | ${formatKb(iconsCoreStats.gzipBytes)} gzip`,
);
console.log(
  `  icons-deferred (${iconsDeferredFile}): ${formatKb(iconsDeferredStats.rawBytes)} raw | ${formatKb(iconsDeferredStats.gzipBytes)} gzip`,
);
console.log(
  `  PostComposer (${postComposerFile}): ${formatKb(postComposerStats.rawBytes)} raw | ${formatKb(postComposerStats.gzipBytes)} gzip | ${postComposerDirectImports.length} direct imports (budget <= ${formatKb(POST_COMPOSER_MAX_RAW_BYTES)} raw / ${formatKb(POST_COMPOSER_MAX_GZIP_BYTES)} gzip / ${POST_COMPOSER_MAX_DIRECT_IMPORTS} imports)`,
);
console.log(
  `  PostDetailView (${postDetailFile}): ${formatKb(postDetailStats.rawBytes)} raw | ${formatKb(postDetailStats.gzipBytes)} gzip | ${visitedPostDetailChunks.size - 1} static deps`,
);
console.log(
  `  ProfileView (${profileViewFile}): ${formatKb(profileViewStats.rawBytes)} raw | ${formatKb(profileViewStats.gzipBytes)} gzip | ${visitedProfileViewChunks.size - 1} static deps`,
);
console.log(
  `  NotificationsView (${notificationsViewFile}): ${formatKb(notificationsViewStats.rawBytes)} raw | ${formatKb(notificationsViewStats.gzipBytes)} gzip | ${visitedNotificationsViewChunks.size - 1} static deps`,
);
console.log(
  `  MessagesView (${messagesViewFile}): ${formatKb(messagesViewStats.rawBytes)} raw | ${formatKb(messagesViewStats.gzipBytes)} gzip | ${visitedMessagesViewChunks.size - 1} static deps`,
);
console.log(
  `  PostInteractionsDialog (${postInteractionsFile}): ${formatKb(postInteractionsStats.rawBytes)} raw | ${formatKb(postInteractionsStats.gzipBytes)} gzip`,
);
console.log(
  `  AdminPage (${adminFile}): ${formatKb(adminStats.rawBytes)} raw | ${formatKb(adminStats.gzipBytes)} gzip`,
);
console.log(
  `  SettingsPage (${settingsFile}): ${formatKb(settingsStats.rawBytes)} raw | ${formatKb(settingsStats.gzipBytes)} gzip`,
);
console.log(
  `  ImageCropDialog (${cropFile}): ${formatKb(cropStats.rawBytes)} raw | ${formatKb(cropStats.gzipBytes)} gzip`,
);
console.log(`  total JS chunks: ${assetFiles.length}`);
console.log(
  `  public-route-preload.json: ${preloadManifest.community.length} community chunks`,
);
