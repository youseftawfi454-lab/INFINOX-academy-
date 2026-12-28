import { NextRequest, NextResponse } from 'next/server';
import type { CertificateVerifyResponse } from '@/lib/api/types';

const API_BASE_URL = (
  process.env.API_URL ||
  process.env.API_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1'
).replace(/\/+$/, '');

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const cleaned = decodeURIComponent(code || '').trim().toUpperCase();
  if (!cleaned) {
    return NextResponse.json({ status: 'NOT_FOUND' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetch(
      `${API_BASE_URL}/certificates/verify/${encodeURIComponent(cleaned)}`,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      },
    );

    if (res.status === 404) {
      return NextResponse.json({ status: 'NOT_FOUND' });
    }
    if (!res.ok) {
      return NextResponse.json({ status: 'OFFLINE' });
    }
    const certificate = (await res.json()) as CertificateVerifyResponse;
    return NextResponse.json({ status: 'OK', certificate });
  } catch {
    return NextResponse.json({ status: 'OFFLINE' });
  } finally {
    clearTimeout(timer);
  }
}
