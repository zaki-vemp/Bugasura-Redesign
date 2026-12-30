import { NextRequest, NextResponse } from 'next/server';
import { isAllowedRequestOrigin } from '@/lib/oauth';
import { clearSessionCookie } from '@/lib/server-session';

export async function POST(request: NextRequest) {
  if (!isAllowedRequestOrigin(request.headers.get('origin'))) {
    return NextResponse.json({ error: 'Forbidden origin' }, { status: 403 });
  }
  const response = NextResponse.json({ ok: true, authenticated: false });
  clearSessionCookie(request, response);
  return response;
}
