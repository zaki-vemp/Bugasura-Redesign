import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/server-session';

export async function GET(request: NextRequest) {
  const session = getServerSession(request);
  return NextResponse.json({
    connected: Boolean(session),
    oauthConfigured: Boolean(process.env['BUGASURA_CLIENT_ID']?.trim()),
  });
}
