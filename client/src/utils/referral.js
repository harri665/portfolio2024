// Referral tags on links Harrison sends out: ?ref=res-ml on a resume, ?ref=cl-<company> on a
// cover letter. Read once when the page opens, kept for the rest of the tab's visit so every
// page view in it is tagged, and taken out of the address bar so a forwarded link doesn't
// carry it. utm_source (ChatGPT adds utm_source=chatgpt.com) counts too when there's no ref.

const KEY = 'visitRef';
const VALID = /^[a-z0-9][a-z0-9._-]{0,39}$/i;

export function captureReferral() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    const ref = url.searchParams.get('ref');
    const utm = url.searchParams.get('utm_source');
    const tag = ref && VALID.test(ref) ? ref : utm && VALID.test(`utm-${utm}`) ? `utm-${utm}` : null;
    if (tag) window.sessionStorage.setItem(KEY, tag.toLowerCase());
    if (url.searchParams.has('ref')) {
      url.searchParams.delete('ref');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // storage blocked or a malformed address; the visit is still logged, just untagged
  }
}

export function getReferral() {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
