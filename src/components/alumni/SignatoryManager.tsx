'use client'
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { createClient } from '@/lib/supabase/client'

const TYPES: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

async function looksLikeImage(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const png = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
  const jpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  const webp = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  return png || jpg || webp
}

export default function SignatoryManager() {
  const supabase = createClient() as any
  const [rows, setRows] = useState<any[]>([])
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [role, setRole] = useState('')
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [order, setOrder] = useState('1')
  const [file, setFile] = useState<File | null>(null)

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('list_signatories')
    if (error) { toast.error(error.message); return }
    const list = (data as any[]) ?? []
    setRows(list)
    const map: Record<string, string> = {}
    for (const r of list) {
      if (r.signature_path) {
        const { data: u } = await supabase.storage.from('document-assets').createSignedUrl(r.signature_path, 300)
        if (u?.signedUrl) map[r.id] = u.signedUrl
      }
    }
    setUrls(map)
  }, [])
  useEffect(() => { load() }, [load])

  async function upload(f: File, folder: 'signatures' | 'seals'): Promise<string | null> {
    if (!TYPES[f.type]) { toast.error('Use a PNG, JPEG or WebP image.'); return null }
    if (f.size > 1_000_000) { toast.error('The image must be under 1 MB.'); return null }
    if (!(await looksLikeImage(f))) { toast.error('That file is not a valid image.'); return null }
    const { data: scope } = await supabase.rpc('my_document_scope')
    if (!scope) { toast.error('Your account is not set up for documents.'); return null }
    const path = `${scope}/${folder}/${crypto.randomUUID()}.${TYPES[f.type]}`
    const { error } = await supabase.storage.from('document-assets').upload(path, f, { contentType: f.type, upsert: false })
    if (error) { toast.error(error.message); return null }
    return path
  }

  function reset() { setEditId(null); setRole(''); setName(''); setTitle(''); setOrder('1'); setFile(null) }

  async function saveSignatory() {
    setBusy(true)
    let path: string | null = null
    if (file) { path = await upload(file, 'signatures'); if (!path) { setBusy(false); return } }
    const { error } = await supabase.rpc('save_signatory', {
      p_id: editId, p_role_label: role, p_holder_name: name, p_holder_title: title, p_signature_path: path,
      p_is_seal: false, p_sequence: Number(order) || 1, p_is_active: true,
    })
    setBusy(false)
    if (error) toast.error(error.message); else { toast.success('Saved'); reset(); load() }
  }
  async function setActive(r: any, active: boolean) {
    const { error } = await supabase.rpc('save_signatory', {
      p_id: r.id, p_role_label: r.role_label, p_holder_name: r.holder_name, p_holder_title: r.holder_title, p_signature_path: null,
      p_is_seal: r.is_seal, p_sequence: r.sequence, p_is_active: active,
    })
    if (error) toast.error(error.message); else load()
  }
  async function uploadSeal(f: File | null) {
    if (!f) return
    setBusy(true)
    const path = await upload(f, 'seals')
    if (path) {
      const { error } = await supabase.rpc('save_signatory', {
        p_id: null, p_role_label: 'Official seal', p_holder_name: null, p_holder_title: null, p_signature_path: path,
        p_is_seal: true, p_sequence: 1, p_is_active: true,
      })
      if (error) toast.error(error.message); else { toast.success('Seal saved'); load() }
    }
    setBusy(false)
  }
  function edit(r: any) { setEditId(r.id); setRole(r.role_label ?? ''); setName(r.holder_name ?? ''); setTitle(r.holder_title ?? ''); setOrder(String(r.sequence ?? 1)); setFile(null) }

  const signers = rows.filter(r => !r.is_seal)
  const seals = rows.filter(r => r.is_seal)
  const activeSeal = seals.find(r => r.is_active)

  return (
    <div className="flex flex-col gap-6">
      <div className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">{editId ? 'Edit signatory' : 'Add a signatory'}</h2>
        <div className="grid gap-2 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs text-ink-muted">Role (for example Principal, Registrar)
            <input value={role} onChange={e => setRole(e.target.value)} className="input input-sm" maxLength={80} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">Full name
            <input value={name} onChange={e => setName(e.target.value)} className="input input-sm" maxLength={120} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">Title shown under the name (optional)
            <input value={title} onChange={e => setTitle(e.target.value)} className="input input-sm" maxLength={120} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-ink-muted">Position on the certificate (1 is first)
            <input value={order} onChange={e => setOrder(e.target.value)} type="number" min={1} max={9} className="input input-sm" />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Signature image (PNG, JPEG or WebP, under 1 MB){editId ? ' - leave empty to keep the current one' : ''}
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <div className="flex gap-2">
          <button disabled={busy} onClick={saveSignatory} className="btn-primary btn-sm btn">{editId ? 'Save changes' : 'Add signatory'}</button>
          {editId && <button onClick={reset} className="text-xs text-ink-muted hover:underline">Cancel</button>}
        </div>
        <p className="text-xs text-ink-faint">A certificate shows up to four active signatories. If you add none, the principal from your school profile is used.</p>
      </div>

      <div className="card divide-y divide-surface-100">
        {signers.length === 0 && <p className="p-4 text-sm text-ink-muted">No signatories added yet.</p>}
        {signers.map(r => (
          <div key={r.id} className="p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-3">
              {urls[r.id] ? <img src={urls[r.id]} alt="" className="h-10 w-24 object-contain border border-surface-200 rounded bg-white" /> : <div className="h-10 w-24 border border-dashed border-surface-200 rounded text-[10px] text-ink-faint flex items-center justify-center">No image</div>}
              <div>
                <p className="font-medium">{r.holder_name || '(no name)'} <span className="text-xs text-ink-faint">position {r.sequence}</span></p>
                <p className="text-xs text-ink-muted">{r.role_label}{r.holder_title ? ` - ${r.holder_title}` : ''}{r.is_active ? '' : ' - inactive'}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={() => edit(r)} className="btn-secondary btn-sm btn">Edit</button>
              <button onClick={() => setActive(r, !r.is_active)} className="btn-secondary btn-sm btn">{r.is_active ? 'Deactivate' : 'Activate'}</button>
            </div>
          </div>))}
      </div>

      <div className="card p-4 flex flex-col gap-3">
        <h2 className="font-semibold text-sm text-ink">Official seal</h2>
        {activeSeal && urls[activeSeal.id] ? <img src={urls[activeSeal.id]} alt="" className="h-20 w-20 object-contain border border-surface-200 rounded bg-white" /> : <p className="text-xs text-ink-muted">No seal uploaded. Certificates show an empty seal area.</p>}
        <label className="flex flex-col gap-1 text-xs text-ink-muted">Upload a seal or stamp image (PNG with a transparent background works best)
          <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => uploadSeal(e.target.files?.[0] ?? null)} />
        </label>
      </div>
    </div>
  )
}
