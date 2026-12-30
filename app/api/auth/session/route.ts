import { NextRequest, NextResponse } from 'next/server';
import { bugasuraGet } from '@/lib/bugasura-server';
import {
  clearSessionCookie,
  getServerSession,
  setSessionCookie,
  verifyMutationOrigin,
} from '@/lib/server-session';
import type { AuthScheme, BugasuraUser } from '@/lib/types';

export async function GET(req: NextRequest) {
  const session = getServerSession(req);
  if (!session) {
    return NextResponse.json({ authenticated: false });
  }

  const result = await bugasuraGet<{ user_details?: BugasuraUser }>(session, '/users/get');
  if (!result.ok || !result.data?.user_details) {
    const res = NextResponse.json({
      authenticated: false,
      error: result.error || 'Session expired.',
    });
    clearSessionCookie(req, res);
    return res;
  }

  return NextResponse.json({
    authenticated: true,
    scheme: session.scheme,
    user: result.data.user_details,
  });
}

export async function POST(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  let body: { scheme?: unknown; token?: unknown };
  try {
    body = (await req.json()) as { scheme?: unknown; token?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const scheme: AuthScheme = body.scheme === 'Bearer' ? 'Bearer' : 'Basic';
  const rawToken = typeof body.token === 'string' ? body.token.trim() : '';

  if (!rawToken) {
    return NextResponse.json(
      { error: scheme === 'Bearer' ? 'Enter your OAuth access token.' : 'Enter your Bugasura API key.' },
      { status: 400 }
    );
  }

  if (scheme === 'Basic' && rawToken.length > 100) {
    return NextResponse.json(
      { error: 'API keys must be 100 characters or fewer. Use Access Token (Bearer) for OAuth tokens.' },
      { status: 400 }
    );
  }

  const verification = await bugasuraGet<{ user_details?: BugasuraUser }>(
    { scheme, token: rawToken },
    '/users/get'
  );

  if (!verification.ok || !verification.data?.user_details) {
    return NextResponse.json(
      {
        error:
          verification.error ||
          'Authentication failed. Double-check your Bugasura credentials and try again.',
      },
      { status: verification.status === 401 ? 401 : 400 }
    );
  }

  const res = NextResponse.json({
    authenticated: true,
    scheme,
    user: verification.data.user_details,
  });
  setSessionCookie(req, res, scheme, rawToken);
  return res;
}

export async function DELETE(req: NextRequest) {
  if (!verifyMutationOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }
  const res = NextResponse.json({ authenticated: false });
  clearSessionCookie(req, res);
  return res;
}
