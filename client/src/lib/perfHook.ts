export interface AtdPerfHook {
  onPostCardRender?: (postId: string) => void;
  onHashtagTextParse?: (content: string) => void;
}

declare global {
  interface Window {
    __ATD_PERF_HOOK__?: AtdPerfHook;
  }
}

export function getPerfHook(): AtdPerfHook | undefined {
  return (globalThis as { __ATD_PERF_HOOK__?: AtdPerfHook }).__ATD_PERF_HOOK__;
}
