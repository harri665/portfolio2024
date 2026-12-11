import { captureReferral, getReferral } from './referral';

function visit(path) {
  window.sessionStorage.clear();
  window.history.replaceState(null, '', path);
  captureReferral();
}

test('keeps a resume ref and takes it out of the address', () => {
  visit('/BlackHole?ref=res-ml');
  expect(getReferral()).toBe('res-ml');
  expect(window.location.pathname + window.location.search).toBe('/BlackHole');
});

test('leaves other query params alone', () => {
  visit('/?site=cs&ref=cl-mach9#top');
  expect(getReferral()).toBe('cl-mach9');
  expect(window.location.search).toBe('?site=cs');
  expect(window.location.hash).toBe('#top');
});

test('falls back to utm_source when there is no ref', () => {
  visit('/MPM?utm_source=chatgpt.com');
  expect(getReferral()).toBe('utm-chatgpt.com');
  expect(window.location.search).toBe('?utm_source=chatgpt.com');
});

test('ignores a malformed ref but still cleans the address', () => {
  visit('/?ref=%3Cscript%3E');
  expect(getReferral()).toBeNull();
  expect(window.location.search).toBe('');
});

test('a later page in the same tab keeps the first ref', () => {
  visit('/?ref=res-general');
  window.history.replaceState(null, '', '/relight');
  captureReferral();
  expect(getReferral()).toBe('res-general');
});
