import TemplateList from '@/components/alumni/TemplateList'

export const dynamic = 'force-dynamic'

export default function TemplatesPage() {
  return (
    <div className="flex flex-col gap-5 max-w-4xl">
      <div>
        <h1 className="page-title">Certificate templates</h1>
        <p className="page-subtitle">Upload your institution&apos;s own certificate design and place the student details, signatures, seal and QR code on it. Only one template is active for each qualification. Editing a template never changes a certificate that has already been issued.</p>
      </div>
      <TemplateList />
    </div>
  )
}
