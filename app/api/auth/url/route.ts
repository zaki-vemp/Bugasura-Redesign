import { NextRequest, NextResponse } from 'next/server';
import {
  BUGASURA_OAUTH_SCOPE,
  createOAuthState,
  getOAuthAuthorizeUrl,
  getRedirectUri,
  OAUTH_STATE_COOKIE_NAME,
} from '@/lib/oauth';
import { isHttpsRequest } from '@/lib/server-session';

export async function GET(request: NextRequest) {
  const clientId = process.env['BUGASURA_CLIENT_ID']?.trim();
  const redirectUri = getRedirectUri('/auth/callback');

  if (!clientId) {
    return NextResponse.json({
      configured: false,
      redirectUri,
      error:
        'Bugasura OAuth is not configured yet. Add BUGASURA_CLIENT_ID and BUGASURA_CLIENT_SECRET in Settings > Secrets, or sign in with your API key below.',
    });
  }

  const { state, nonce, codeChallenge } = createOAuthState();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: process.env['BUGASURA_OAUTH_SCOPE']?.trim() || BUGASURA_OAUTH_SCOPE,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  const authorizeUrl = `${getOAuthAuthorizeUrl()}?${params.toString()}`;
  const secure = isHttpsRequest(request);

  const response = NextResponse.json({
    configured: true,
    url: authorizeUrl,
    redirectUri,
  });

  // Unpartitioned cookie so the top-level OAuth popup callback can validate CSRF state
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, nonce, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/auth/callback',
    maxAge: 600,
  });

  return response;
}
