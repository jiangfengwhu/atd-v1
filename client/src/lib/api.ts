import { uploadImage } from '@/lib/apiClient';
import * as authApi from '@/lib/authApi';
import * as dmApi from '@/lib/dmApi';
import * as draftsApi from '@/lib/draftsApi';
import * as feedApi from '@/lib/feedApi';
import * as moderationListsApi from '@/lib/moderationListsApi';
import * as notificationsApi from '@/lib/notificationsApi';
import * as safetyApi from '@/lib/safetyApi';
import * as scheduledPostsApi from '@/lib/scheduledPostsApi';
import * as userApi from '@/lib/userApi';
import * as webPushApi from '@/lib/webPushApi';

export {
  ApiError,
  type ApiErrorKind,
  type RequestJsonInit,
  requestJson,
  resetUnauthorizedThrottle,
  type SessionScope,
  subscribeUnauthorized,
  type UnauthorizedEvent,
  UPLOAD_PROGRESS_THROTTLE_MS,
  UPLOAD_REQUEST_TIMEOUT_MS,
  type UploadedImageResponse,
  type UploadImageOptions,
  uploadImage,
  uploadImageWithXhr,
} from '@/lib/apiClient';
export type * from '@/lib/apiTypes';

export const api = {
  uploadImage,
  ...authApi,
  ...userApi,
  ...feedApi,
  ...dmApi,
  ...draftsApi,
  ...moderationListsApi,
  ...safetyApi,
  ...scheduledPostsApi,
  ...notificationsApi,
  ...webPushApi,
};
