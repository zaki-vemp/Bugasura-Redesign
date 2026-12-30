import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeOAuthState,
  createCodeChallenge,
  createOAuthState,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
} from './oauth';

test('createOAuthState and consumeOAuthState enforce single-use browser-bound CSRF state', () => {
  const { state, nonce, codeVerifier, codeChallenge } = createOAuthState();
  assert.equal(createCodeChallenge(codeVerifier), codeChallenge);

  // Wrong nonce fails and consumes state
  assert.deepEqual(consumeOAuthState(state, 'wrong-nonce'), { ok: false });
  assert.deepEqual(consumeOAuthState(state, nonce), { ok: false });

  // Valid nonce succeeds once and returns PKCE verifier
  const fresh = createOAuthState();
  const result = consumeOAuthState(fresh.state, fresh.nonce);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.codeVerifier, fresh.codeVerifier);
  }
  // Replay fails
  assert.deepEqual(consumeOAuthState(fresh.state, fresh.nonce), { ok: false });
});

test('getRedirectUri strips trailing slashes from APP_URL', () => {
  const prev = process.env['APP_URL'];
  try {
    process.env['APP_URL'] = 'https://example-app.run.app///';
    assert.equal(getRedirectUri('/auth/callback'), 'https://example-app.run.app/auth/callback');
    assert.equal(isAllowedRequestOrigin('https://example-app.run.app'), true);
    assert.equal(isAllowedRequestOrigin('https://evil-app.run.app'), false);
    assert.equal(isAllowedRequestOrigin(undefined), false);
  } finally {
    if (prev === undefined) {
      delete process.env['APP_URL'];
    } else {
      process.env['APP_URL'] = prev;
    }
  }
});

test('renderOAuthCallbackHtml escapes script tags and omits tokens', () => {
  const okHtml = renderOAuthCallbackHtml(true);
  assert.match(okHtml, /OAUTH_AUTH_SUCCESS/);
  assert.match(okHtml, /window\.location\.origin/);

  const errHtml = renderOAuthCallbackHtml(false, '</script><script>alert(1)</script>');
  assert.equal(errHtml.includes('</script><script>alert(1)'), false);
  assert.match(errHtml, /\\u003c\/script>/);
});
