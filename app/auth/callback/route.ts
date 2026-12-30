import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet } from '@/lib/bugasura-server';
import {
  consumeOAuthState,
  getOAuthTokenUrl,
  getRedirectUri,
  OAUTH_STATE_COOKIE_NAME,
  renderOAuthCallbackHtml,
} from '@/lib/oauth';
import { isHttpsRequest, setSessionCookie } from '@/lib/server-session';
import type { BugasuraUser } from '@/lib/types';

function htmlResponse(html: string, status: number): NextResponse {
  return new NextResponse(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code') ?? undefined;
  const state = request.nextUrl.searchParams.get('state') ?? undefined;
  const providerError = request.nextUrl.searchParams.get('error') ?? undefined;
  const providerErrorDesc = request.nextUrl.searchParams.get('error_description') ?? undefined;
  const stateNonce = request.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;
  const secure = isHttpsRequest(request);

  const clearStateCookie = (resp: NextResponse): NextResponse => {
    resp.cookies.set(OAUTH_STATE_COOKIE_NAME, '', {
      httpOnly: true,
      secure,
      sameSite: secure ? 'none' : 'lax',
      path: '/auth/callback',
      maxAge: 0,
    });
    return resp;
  };

  if (providerError) {
    return clearStateCookie(
      htmlResponse(
        renderOAuthCallbackHtml(false, providerErrorDesc || providerError),
        400
      )
    );
  }

  const stateCheck = consumeOAuthState(state, stateNonce);
  if (!code || !stateCheck.ok) {
    return clearStateCookie(
      htmlResponse(
        renderOAuthCallbackHtml(false, 'Sign-in verification expired or mismatched. Please try again.'),
        400
      )
    );
  }

  const clientId = process.env['BUGASURA_CLIENT_ID']?.trim() || '';
  const clientSecret = process.env['BUGASURA_CLIENT_SECRET']?.trim() || '';
  if (!clientId) {
    return clearStateCookie(
      htmlResponse(
        renderOAuthCallbackHtml(false, 'Bugasura OAuth client ID is not configured on the server.'),
        500
      )
    );
  }

  try {
    const bodyParams = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      redirect_uri: getRedirectUri('/auth/callback'),
      code_verifier: stateCheck.codeVerifier,
    });
    if (clientSecret) {
      bodyParams.set('client_secret', clientSecret);
    }

    const tokenResp = await fetch(getOAuthTokenUrl(), {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: bodyParams,
      signal: AbortSignal.timeout(12000),
      cache: 'no-store',
    });

    const tokenData = (await tokenResp.json().catch(() => ({}))) as {
      access_token?: string;
      error?: string;
      error_description?: string;
      message?: string;
    };

    if (!tokenResp.ok || !tokenData.access_token) {
      const errMsg =
        tokenData.error_description ||
        tokenData.message ||
        tokenData.error ||
        `Token exchange failed (${tokenResp.status}).`;
      return clearStateCookie(
        htmlResponse(renderOAuthCallbackHtml(false, errMsg), 400)
      );
    }

    const accessToken = tokenData.access_token.trim();
    const verification = await bugasuraGet<{ user_details?: BugasuraUser }>(
      { scheme: 'Bearer', token: accessToken },
      '/users/get'
    );
    if (!verification.ok || !verification.data?.user_details) {
      return clearStateCookie(
        htmlResponse(
          renderOAuthCallbackHtml(
            false,
            verification.error || 'Signed in, but could not verify Bugasura account access.'
          ),
          400
        )
      );
    }

    const response = htmlResponse(renderOAuthCallbackHtml(true), 200);
    setSessionCookie(request, response, 'Bearer', accessToken);
    return clearStateCookie(response);
  } catch {
    // Avoid 502/503/504 so Nginx never intercepts callback responses with warmup.html
    return clearStateCookie(
      htmlResponse(
        renderOAuthCallbackHtml(false, 'Unable to complete Bugasura sign-in. Please try again.'),
        500
      )
    );
  }
}
