import { NextResponse } from 'next/server'
import { supabaseAdmin, isSupabaseConfigured } from '@/lib/supabase'
import { slugify } from '@/lib/format'

function isAuthorized(request) {
  const token = request.headers.get('x-admin-token') || ''
  return Boolean(process.env.ADMIN_TOKEN) && token === process.env.ADMIN_TOKEN
}

function unauthorized() {
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}

function notConfigured() {
  return NextResponse.json(
    { error: 'Categories storage is not configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing)' },
    { status: 503 }
  )
}

function fromDb(c) {
  return {
    id: c.id,
    name: c.name || '',
    slug: c.slug || slugify(c.name),
    description: c.description || '',
    image: c.image || '',
    sortOrder: Number(c.sort_order) || 0,
    active: c.active !== false,
  }
}

export async function GET(request) {
  if (!isSupabaseConfigured()) return notConfigured()
  const isAdmin = isAuthorized(request)
  try {
    const { data, error } = await supabaseAdmin
      .from('categories')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })
    if (error) throw new Error(error.message)
    let list = (data || []).map(fromDb)
    /* Public callers only see active categories; the dashboard sees all. */
    if (!isAdmin) list = list.filter((c) => c.active)
    return NextResponse.json({ categories: list })
  } catch (error) {
    console.error('[API Categories] GET error:', error.message)
    return NextResponse.json({ error: 'Failed to load categories' }, { status: 500 })
  }
}

async function uniqueCategorySlug(base) {
  let slug = base
  for (let i = 2; i < 200; i++) {
    const { data } = await supabaseAdmin.from('categories').select('id').eq('slug', slug).limit(1)
    if (!data || !data.length) return slug
    slug = `${base}-${i}`
  }
  return `${base}-${Date.now().toString(36)}`
}

export async function POST(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const body = await request.json()
    const name = String(body.name || '').trim()
    if (name.length < 2) {
      return NextResponse.json({ error: 'Category name is required', errors: ['name'] }, { status: 400 })
    }
    const baseSlug = body.slug ? slugify(body.slug) : (slugify(name) || `category-${Date.now().toString(36)}`)
    const slug = await uniqueCategorySlug(baseSlug)
    const id = /^[a-z0-9-]+$/.test(String(body.id || '')) ? String(body.id) : slug
    const row = {
      id,
      name,
      slug,
      description: body.description ? String(body.description).trim() : null,
      image: body.image ? String(body.image).trim() : null,
      sort_order: Number(body.sortOrder) || 0,
      active: body.active !== false,
    }
    const { data, error } = await supabaseAdmin.from('categories').insert([row]).select().single()
    if (error) throw new Error(error.message)
    return NextResponse.json({ category: fromDb(data) }, { status: 201 })
  } catch (error) {
    console.error('[API Categories] POST error:', error.message)
    return NextResponse.json({ error: 'Failed to create category' }, { status: 500 })
  }
}

export async function PUT(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const body = await request.json()
    const id = String(body.id || '').trim()
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    const patch = {}
    if (body.name !== undefined) {
      const name = String(body.name).trim()
      if (name.length < 2) return NextResponse.json({ error: 'Category name is required', errors: ['name'] }, { status: 400 })
      patch.name = name
    }
    if (body.slug !== undefined) {
      const s = slugify(body.slug)
      if (!s) return NextResponse.json({ error: 'Invalid slug', errors: ['slug'] }, { status: 400 })
      patch.slug = s
    }
    if (body.description !== undefined) patch.description = body.description ? String(body.description).trim() : null
    if (body.image !== undefined) patch.image = body.image ? String(body.image).trim() : null
    if (body.sortOrder !== undefined) patch.sort_order = Number(body.sortOrder) || 0
    if (body.active !== undefined) patch.active = Boolean(body.active)
    if (!Object.keys(patch).length) return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
    const { data, error } = await supabaseAdmin.from('categories').update(patch).eq('id', id).select().maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return NextResponse.json({ error: 'Category not found' }, { status: 404 })
    return NextResponse.json({ category: fromDb(data) })
  } catch (error) {
    console.error('[API Categories] PUT error:', error.message)
    return NextResponse.json({ error: 'Failed to update category' }, { status: 500 })
  }
}

export async function DELETE(request) {
  if (!isAuthorized(request)) return unauthorized()
  if (!isSupabaseConfigured()) return notConfigured()
  try {
    const id = new URL(request.url).searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 })
    const { error } = await supabaseAdmin.from('categories').delete().eq('id', id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API Categories] DELETE error:', error.message)
    return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 })
  }
}
