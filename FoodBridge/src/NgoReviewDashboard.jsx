import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from './auth/authContext.js'
import { supabase } from './lib/supabase.js'
import './dashboard.css'
import './ngoReview.css'

const reviewColumns =
  'id,user_id,organization_name,country,registration_type,registration_number,issuing_authority,document_path,submitted_at'
const currentYear = new Date().getFullYear()

function errorText(error) {
  if (typeof error === 'string') return error
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object' && typeof error.message === 'string') {
    return error.message
  }
  return 'An unexpected error occurred while reviewing submissions.'
}

function submittedLabel(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Submission date unavailable'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export default function NgoReviewDashboard() {
  const { authLoading, user } = useAuth()
  const [submissions, setSubmissions] = useState([])
  const [documentUrls, setDocumentUrls] = useState({})
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [refreshingClaims, setRefreshingClaims] = useState(false)
  const canReview = user?.app_metadata?.role === 'admin'

  async function refreshReviewerAccess() {
    if (!supabase) return
    setRefreshingClaims(true)
    setError('')
    try {
      const { error: refreshError } = await supabase.auth.refreshSession()
      if (refreshError) throw refreshError
    } catch (refreshError) {
      setError(`Could not refresh reviewer access: ${errorText(refreshError)}`)
    } finally {
      setRefreshingClaims(false)
    }
  }

  useEffect(() => {
    if (authLoading || !user || !canReview || !supabase) return undefined

    let active = true
    supabase
      .from('ngo_verifications')
      .select(reviewColumns)
      .eq('status', 'pending')
      .order('submitted_at', { ascending: true })
      .then(({ data, error: queryError }) => {
        if (!active) return
        if (queryError) throw queryError
        setSubmissions(data ?? [])
        setDocumentUrls({})
      })
      .catch((queryError) => {
        if (active) setError(`Could not load review submissions: ${errorText(queryError)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [authLoading, canReview, reload, user])

  async function showDocument(submission) {
    if (!supabase) return
    setError('')
    try {
      const { data, error: urlError } = await supabase.storage
        .from('ngo-verification-documents')
        .createSignedUrl(submission.document_path, 60)
      if (urlError) throw urlError
      setDocumentUrls((current) => ({ ...current, [submission.id]: data.signedUrl }))
    } catch (urlError) {
      setError(`Could not open this document: ${errorText(urlError)}`)
    }
  }

  async function decideSubmission(submission, status) {
    if (!supabase || busyId) return
    setBusyId(submission.id)
    setError('')
    try {
      const { data, error: updateError } = await supabase
        .from('ngo_verifications')
        .update({ status, reviewed_at: new Date().toISOString() })
        .eq('id', submission.id)
        .eq('status', 'pending')
        .select('id')
        .maybeSingle()
      if (updateError) throw updateError
      if (!data) {
        throw new Error('This submission was already reviewed. Refresh the queue.')
      }
      setSubmissions((current) => current.filter((item) => item.id !== submission.id))
      setDocumentUrls((current) => {
        const next = { ...current }
        delete next[submission.id]
        return next
      })
    } catch (updateError) {
      setError(`Could not save your decision: ${errorText(updateError)}`)
    } finally {
      setBusyId('')
    }
  }

  if (authLoading) {
    return <main className="dashboard-loading" role="status">Checking reviewer access…</main>
  }
  if (!user) return <Navigate to="/login?next=admin-review" replace />
  if (!canReview) {
    return (
      <main className="ngo-review-denied">
        <h1>Reviewer access required</h1>
        <p>This page is available only to authorized ShareBite reviewers.</p>
        {error && <div className="dashboard-error" role="alert">{error}</div>}
        <button
          className="button button-outline"
          type="button"
          disabled={refreshingClaims}
          onClick={refreshReviewerAccess}
        >
          {refreshingClaims ? 'Refreshing access…' : 'Refresh reviewer access'}
        </button>
        <Link className="button button-outline" to="/dashboard">Back to dashboard</Link>
      </main>
    )
  }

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
        </div>
      </header>

      <main className="dashboard-main ngo-review-main">
        <div className="dashboard-section-heading">
          <div>
            <div className="eyebrow">AUTHORIZED REVIEWERS</div>
            <h1>Organization submissions</h1>
            <p>Review registration evidence before marking an organization verified.</p>
          </div>
          <button
            className="button button-outline"
            type="button"
            disabled={loading}
            onClick={() => {
              setError('')
              setLoading(true)
              setReload((value) => value + 1)
            }}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {error && <div className="dashboard-error" role="alert">{error}</div>}
        {loading ? (
          <div className="dashboard-empty" role="status">Loading pending submissions…</div>
        ) : submissions.length === 0 ? (
          <div className="dashboard-empty">
            <h2>No pending submissions</h2>
            <p>New NGO registration documents will appear here for review.</p>
          </div>
        ) : (
          <div className="ngo-review-list">
            {submissions.map((submission) => (
              <article className="ngo-review-card" key={submission.id}>
                <div>
                  <span className="ngo-status-badge pending">Review pending</span>
                  <h2>{submission.organization_name}</h2>
                  <dl>
                    <div><dt>Country</dt><dd>{submission.country}</dd></div>
                    <div><dt>Registration type</dt><dd>{submission.registration_type}</dd></div>
                    <div><dt>Registration number</dt><dd>{submission.registration_number}</dd></div>
                    <div><dt>Issuing authority</dt><dd>{submission.issuing_authority}</dd></div>
                    <div><dt>Submitted</dt><dd>{submittedLabel(submission.submitted_at)}</dd></div>
                  </dl>
                </div>
                <div className="ngo-review-actions">
                  {documentUrls[submission.id] ? (
                    <a
                      className="button button-outline"
                      href={documentUrls[submission.id]}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open private document
                    </a>
                  ) : (
                    <button className="button button-outline" type="button" onClick={() => showDocument(submission)}>
                      Create secure document link
                    </button>
                  )}
                  <div>
                    <button
                      className="button button-outline"
                      type="button"
                      disabled={Boolean(busyId)}
                      onClick={() => decideSubmission(submission, 'rejected')}
                    >
                      {busyId === submission.id ? 'Saving…' : 'Reject'}
                    </button>
                    <button
                      className="button button-primary"
                      type="button"
                      disabled={Boolean(busyId)}
                      onClick={() => decideSubmission(submission, 'verified')}
                    >
                      {busyId === submission.id ? 'Saving…' : 'Approve'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        <p className="ngo-review-disclaimer">
          Approving means you reviewed the submitted documents; it is not a government
          endorsement or a guarantee of current legal standing.
        </p>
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
