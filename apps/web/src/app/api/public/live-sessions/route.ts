import { NextResponse } from 'next/server';
import { FALLBACK_LIVE_SESSIONS } from '@/lib/api/fallback-data';
import type { LiveSessionItem } from '@/lib/api/types';

const API_BASE_URL = (
  process.env.API_URL ||
  process.env.API_INTERNAL_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:4000/api/v1'
).replace(/\/+$/, '');

export async function GET() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetch(`${API_BASE_URL}/live-sessions`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (res.ok) {
      const items = (await res.json()) as LiveSessionItem[];
      if (Array.isArray(items)) {
        return NextResponse.json({ source: 'live-api', items });
      }
    }
  } catch {
    // Fallback cleanly when NestJS backend is stopped
  } finally {
    clearTimeout(timer);
  }

  return NextResponse.json({
    source: 'preview-fallback',
    items: FALLBACK_LIVE_SESSIONS,
  });
}
