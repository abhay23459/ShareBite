import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from './auth/authContext.js'
import { supabase } from './lib/supabase.js'
import './dashboard.css'
import './ngoVerification.css'

const verificationColumns =
  'id,organization_name,country,registration_type,registration_number,issuing_authority,status,submitted_at,reviewed_at'
const allowedDocuments = new Map([
  ['application/pdf', 'pdf'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
])
const maxDocumentSize = 10 * 1024 * 1024
const currentYear = new Date().getFullYear()

function errorText(error) {
  if (typeof error === 'string') return error
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object' && typeof error.message === 'string') {
    return error.message
  }
  return 'An unexpected error occurred while submitting your documents.'
}

export default function NgoVerification() {
  const { authLoading, user } = useAuth()
  const [verification, setVerification] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (authLoading || !user || !supabase) return undefined

    let active = true
    supabase
      .from('ngo_verifications')
      .select(verificationColumns)
      .eq('user_id', user.id)
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error: queryError }) => {
        if (!active) return
        if (queryError) throw queryError
        setVerification(data)
      })
      .catch((queryError) => {
        if (active) setError(`Could not load your verification status: ${errorText(queryError)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [authLoading, reload, user])

  async function submitDocuments(event) {
    event.preventDefault()
    if (!supabase || !user) return

    const form = event.currentTarget
    const formData = new FormData(form)
    const value = (name) => String(formData.get(name) ?? '').trim()
    const file = formData.get('document')
    if (!(file instanceof File) || !allowedDocuments.has(file.type)) {
      setError('Upload a PDF, JPG, or PNG registration document.')
      return
    }
    if (file.size === 0 || file.size > maxDocumentSize) {
      setError('Choose a registration document smaller than 10 MB.')
      return
    }

    const documentPath = `${user.id}/${crypto.randomUUID()}.${allowedDocuments.get(file.type)}`
    setSubmitting(true)
    setError('')
    let uploadedPath = ''

    try {
      const { error: uploadError } = await supabase.storage
        .from('ngo-verification-documents')
        .upload(documentPath, file, {
          cacheControl: '0',
          contentType: file.type,
          upsert: false,
        })
      if (uploadError) throw uploadError
      uploadedPath = documentPath

      const { data, error: insertError } = await supabase
        .from('ngo_verifications')
        .insert({
          user_id: user.id,
          organization_name: value('organizationName'),
          country: value('country'),
          registration_type: value('registrationType'),
          registration_number: value('registrationNumber'),
          issuing_authority: value('issuingAuthority'),
          document_path: documentPath,
        })
        .select(verificationColumns)
        .single()
      if (insertError) throw insertError

      setVerification(data)
      form.reset()
    } catch (submitError) {
      let message = errorText(submitError)
      if (uploadedPath) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from('ngo-verification-documents')
            .remove([uploadedPath])
          if (cleanupError) {
            message += ` Uploaded file cleanup also failed: ${errorText(cleanupError)}`
          }
        } catch (cleanupError) {
          message += ` Uploaded file cleanup also failed: ${errorText(cleanupError)}`
        }
      }
      setError(`Could not submit your verification: ${message}`)
    } finally {
      setSubmitting(false)
    }
  }

  if (authLoading) {
    return <main className="dashboard-loading" role="status">Checking your account…</main>
  }
  if (!user) return <Navigate to="/login?next=verify-organization" replace />

  return (
    <div className="dashboard-shell">
      <header className="site-header dashboard-header">
        <Link className="brand" to="/" aria-label="ShareBite home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 36 36">
              <path d="M7 17h22c-.7 7-4.8 11-11 11S7.7 24 7 17Z" />
              <path d="M11 13c0-2 2-2 2-4m5 4c0-2 2-2 2-4m4 4c0-2 2-2 2-4" />
            </svg>
          </span>
          <span>share<span className="brand-accent">bite</span></span>
        </Link>
        <div className="header-actions">
          <span className="account-email" title={user.email}>{user.user_metadata?.full_name || user.email}</span>
          <Link className="button button-outline" to="/dashboard">Dashboard</Link>
          {user.app_metadata?.role === 'admin' && (
            <Link className="button button-outline" to="/admin/ngo-verifications">Review queue</Link>
          )}
        </div>
      </header>

      <main className="dashboard-main ngo-verification-main">
        <div className="dashboard-heading">
          <div>
            <div className="eyebrow">COMMUNITY PARTNERS</div>
            <h1>Verify your organization<span>.</span></h1>
            <p>Share registration evidence for a manual review by ShareBite.</p>
          </div>
        </div>

        {error && <div className="dashboard-error" role="alert">{error}</div>}
        {loading ? (
          <div className="dashboard-empty" role="status">Loading your verification status…</div>
        ) : error ? (
          <div className="dashboard-empty">
            <p>We couldn’t confirm whether you already have a pending submission.</p>
            <button
              className="button button-outline"
              type="button"
              onClick={() => {
                setError('')
                setLoading(true)
                setReload((value) => value + 1)
              }}
            >
              Try again
            </button>
          </div>
        ) : verification?.status === 'verified' ? (
          <section className="ngo-verification-status" aria-live="polite">
            <span className="ngo-status-badge verified">Documents reviewed</span>
            <h2>{verification.organization_name}</h2>
            <p>
              ShareBite reviewed the submitted registration documents. This label is not a
              government endorsement or a guarantee of current legal standing.
            </p>
            <Link className="button button-outline" to="/dashboard">Back to dashboard</Link>
          </section>
        ) : verification?.status === 'pending' ? (
          <section className="ngo-verification-status" aria-live="polite">
            <span className="ngo-status-badge pending">Review pending</span>
            <h2>{verification.organization_name}</h2>
            <p>Your registration details and document are waiting for a manual review.</p>
            <Link className="button button-outline" to="/dashboard">Back to dashboard</Link>
          </section>
        ) : (
          <section className="ngo-verification-panel">
            {verification?.status === 'rejected' && (
              <div className="ngo-rejected-note" role="status">
                The previous submission was not approved. Check your details and submit current
                registration evidence again.
              </div>
            )}
            <form onSubmit={submitDocuments}>
              <label>
                Organization’s legal name
                <input name="organizationName" required minLength="2" maxLength="150" />
              </label>
              <div className="form-row">
                <label>
                  Country
                  <input name="country" defaultValue="India" required maxLength="80" />
                </label>
                <label>
                  Registration type
                  <input name="registrationType" placeholder="e.g. Trust, Society, Section 8" required maxLength="100" />
                </label>
              </div>
              <label>
                Registration number
                <input name="registrationNumber" required maxLength="120" />
              </label>
              <label>
                Issuing authority
                <input name="issuingAuthority" placeholder="Government department or registry" required maxLength="150" />
              </label>
              <label>
                Registration document
                <input
                  name="document"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                  required
                />
              </label>
              <button className="button button-primary submit-button" type="submit" disabled={submitting}>
                {submitting ? 'Submitting…' : 'Submit for review'}
              </button>
              <p className="ngo-privacy-note">
                PDF, JPG, or PNG up to 10 MB. Documents are stored privately and shared only with
                the submitting account and authorized reviewers. A verified label means documents
                were reviewed; it is not a legal guarantee or endorsement.
              </p>
            </form>
          </section>
        )}
      </main>

      <footer className="site-footer">
        <Link className="brand footer-brand" to="/">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 36 36">
              <path d="M7 17h22c-.7 7-4.8 11-11 11S7.7 24 7 17Z" />
              <path d="M11 13c0-2 2-2 2-4m5 4c0-2 2-2 2-4m4 4c0-2 2-2 2-4" />
            </svg>
          </span>
          <span>share<span className="brand-accent">bite</span></span>
        </Link>
        <span>Good food, shared with care.</span>
        <span>© {currentYear} ShareBite Community</span>
      </footer>
    </div>
  )
}
