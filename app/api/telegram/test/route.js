import { NextResponse } from 'next/server'
import { isAdminRequest } from '@/lib/adminAuth'
import { sendTelegramTest, telegramStatus } from '@/services/telegram'

export async function GET(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({ status: telegramStatus() })
}

export async function POST(request) {
  if (!isAdminRequest(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const res = await sendTelegramTest()
  return NextResponse.json(res, { status: res.ok ? 200 : 400 })
}
