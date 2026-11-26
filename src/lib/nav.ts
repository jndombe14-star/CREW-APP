import type { Href, useRouter } from 'expo-router';

// router.back() throws "GO_BACK was not handled" when there is no history (page reload, deep link,
// notification tap). Fall back to a sensible screen instead.
export function safeBack(router: ReturnType<typeof useRouter>, fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
