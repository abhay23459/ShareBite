import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from './authContext.js'
import AuthForm from './AuthForm.jsx'
import './authPages.css'

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 36 36">
        <path d="M7 17h22c-.7 7-4.8 11-11 11S7.7 24 7 17Z" />
        <path d="M11 13c0-2 2-2 2-4m5 4c0-2 2-2 2-4m4 4c0-2 2-2 2-4" />
      </svg>
    </span>
  )
}

export default function AuthPage({ mode }) {
  const navigate = useNavigate()
  const { authLoading, isConfigured, recoveryPending, sessionError, user } = useAuth()
  const [searchParams] = useSearchParams()
  const next = ['share', 'dashboard', 'verify-organization', 'admin-review'].includes(searchParams.get('next'))
    ? searchParams.get('next')
    : ''

  useEffect(() => {
    if (!authLoading && user && mode !== 'reset-password') {
      const destination =
        next === 'dashboard'
          ? '/dashboard'
          : next === 'verify-organization'
            ? '/verify-organization'
            : next === 'admin-review'
              ? '/admin/ngo-verifications'
            : '/'
      navigate(destination, { replace: true })
    }
  }, [authLoading, mode, navigate, next, user])

  function handleSuccess(message) {
    const destination =
      mode === 'reset-password'
        ? '/login'
        : searchParams.get('next') === 'share'
          ? '/?intent=share'
          : searchParams.get('next') === 'dashboard'
            ? '/dashboard'
            : searchParams.get('next') === 'verify-organization'
              ? '/verify-organization'
              : searchParams.get('next') === 'admin-review'
                ? '/admin/ngo-verifications'
                : '/'
    navigate(destination, {
      replace: true,
      state: { authNotice: message },
    })
  }

  return (
    <main className="auth-page">
      <header className="auth-page-header">
        <Link className="brand" to="/" aria-label="ShareBite home">
          <BrandMark />
          <span>share<span className="brand-accent">bite</span></span>
        </Link>
        <Link className="auth-home-link" to="/">Back to ShareBite <span aria-hidden="true">↗</span></Link>
      </header>

      <div className="auth-page-content">
        <aside className="auth-story">
          <div className="eyebrow"><span className="eyebrow-dot" /> GOOD FOOD, GOOD PEOPLE</div>
          <h2>Pass a meal on.<br /><span>Make someone’s day.</span></h2>
          <p>Join neighbors making fresh food easier to find and surplus food easier to share.</p>
          <div className="auth-story-points">
            <div><span>01</span><p>Find food shared nearby</p></div>
            <div><span>02</span><p>Reserve what you need</p></div>
            <div><span>03</span><p>Share a little extra</p></div>
          </div>
          <span className="auth-story-mark" aria-hidden="true">✳</span>
        </aside>

        <section className="auth-panel" aria-live="polite">
          {sessionError && <p className="auth-message auth-error" role="alert">{sessionError}</p>}
          {isConfigured && mode === 'reset-password' && !recoveryPending && !authLoading ? (
            <div className="auth-expired">
              <div className="auth-expired-icon" aria-hidden="true">↻</div>
              <h1>Reset link needed</h1>
              <p>Open the password reset link from your email, or request a new one.</p>
              <Link className="button button-primary auth-submit" to="/forgot-password">Request a reset link</Link>
            </div>
          ) : authLoading && mode === 'reset-password' ? (
            <p className="auth-wait" role="status">Validating your reset link…</p>
          ) : (
            <AuthForm mode={mode} next={next} onSuccess={handleSuccess} />
          )}
        </section>
      </div>

      <footer className="auth-page-footer">
        <span>Good food, shared with care.</span>
        <Link to="/">Explore ShareBite</Link>
      </footer>
    </main>
  )
}
