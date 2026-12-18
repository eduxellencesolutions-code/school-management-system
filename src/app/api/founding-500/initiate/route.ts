import { NextResponse } from 'next/server'

export async function POST() {
  return NextResponse.json(
    { error: 'Founding 500 no longer requires an upfront payment. The offer is applied when you generate your first results.' },
    { status: 410 }
  )
}