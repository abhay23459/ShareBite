import { Link } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from './authContext.js'
import { supabase } from '../lib/supabase.js'

const headings = {
  'sign-in': 'Welcome back.',
  'sign-up': 'Join the neighborhood.',
  'forgot-password': 'Reset your password.',
  'reset-password': 'Choose a new password.',
}

function messageFromError(error) {
  return error instanceof Error
    ? error.message
    : 'Something went wrong. Please try again.'
}

export default function AuthForm({ mode, next, onSuccess }) {
  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const { clearRecovery } = useAuth()
  const isPasswordForm = mode === 'sign-in' || mode === 'sign-up' || mode === 'reset-password'
  const showEmail = mode !== 'reset-password'
  const nextQuery = next === 'share' ? '?next=share' : ''

  async function handleSubmit(event) {
    event.preventDefault()
    if (!supabase) {
      setErrorMessage('Authentication is temporarily unavailable. Please try again later.')
      return
    }

    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') ?? '').trim().toLowerCase()
    const password = String(formData.get('password') ?? '')

    setBusy(true)
    setErrorMessage('')
    setStatusMessage('')

    try {
      if (mode === 'sign-up') {
        const fullName = String(formData.get('fullName') ?? '').trim()
        const confirmPassword = String(formData.get('confirmPassword') ?? '')
        if (password.length < 8) {
          setErrorMessage('Use a password with at least 8 characters.')
          return
        }
        if (password !== confirmPassword) {
          setErrorMessage('Your passwords do not match.')
          return
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        })
        if (error) throw error
        if (data.session) {
          onSuccess('Your account is ready. Welcome to ShareBite!')
        } else {
          setStatusMessage('Check your email to confirm your account, then sign in.')
        }
      } else if (mode === 'sign-in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        onSuccess('You’re signed in. Welcome back!')
      } else if (mode === 'forgot-password') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}${window.location.pathname}`,
        })
        if (error) throw error
        setStatusMessage('If an account exists for this email, a reset link is on its way.')
      } else {
        const confirmPassword = String(formData.get('confirmPassword') ?? '')
        if (password.length < 8) {
          setErrorMessage('Use a password with at least 8 characters.')
          return
        }
        if (password !== confirmPassword) {
          setErrorMessage('Your passwords do not match.')
          return
        }

        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        clearRecovery()
        onSuccess('Your password has been updated.')
      }
    } catch (error) {
      setErrorMessage(messageFromError(error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-form">
      <h1>{headings[mode]}</h1>
      <p className="auth-form-intro">
        {mode === 'sign-up'
          ? 'Create an account to share food and reserve a meal nearby.'
          : mode === 'forgot-password'
            ? 'Enter your email and we’ll send a secure reset link.'
            : mode === 'reset-password'
              ? 'Choose a new password for your ShareBite account.'
              : 'Sign in to share food and find your next good meal.'}
      </p>
      <form onSubmit={handleSubmit}>
        {mode === 'sign-up' && (
          <label>
            Your name
            <input name="fullName" autoComplete="name" required maxLength="80" />
          </label>
        )}
        {showEmail && (
          <label>
            Email address
            <input name="email" type="email" autoComplete="email" required maxLength="254" />
          </label>
        )}
        {isPasswordForm && (
          <label>
            {mode === 'reset-password' ? 'New password' : 'Password'}
            <input
              name="password"
              type="password"
              autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
              minLength="8"
              required
            />
            {mode !== 'sign-in' && <span className="auth-field-hint">Use at least 8 characters.</span>}
          </label>
        )}
        {(mode === 'sign-up' || mode === 'reset-password') && (
          <label>
            Confirm password
            <input name="confirmPassword" type="password" autoComplete="new-password" minLength="8" required />
          </label>
        )}
        {errorMessage && <p className="auth-message auth-error" role="alert">{errorMessage}</p>}
        {statusMessage && <p className="auth-message auth-success" role="status">{statusMessage}</p>}
        <button className="button button-primary auth-submit" type="submit" disabled={busy}>
          {busy
            ? 'Please wait…'
            : mode === 'sign-up'
              ? 'Create account'
              : mode === 'sign-in'
                ? 'Sign in'
                : mode === 'forgot-password'
                  ? 'Send reset link'
                  : 'Update password'}
        </button>
      </form>

      <div className="auth-form-links">
        {mode === 'sign-in' && (
          <>
            <Link to={`/forgot-password${nextQuery}`}>Forgot password?</Link>
            <span>New here? <Link to={`/signup${nextQuery}`}>Create an account</Link></span>
          </>
        )}
        {mode === 'sign-up' && <span>Already a member? <Link to={`/login${nextQuery}`}>Sign in</Link></span>}
        {mode === 'forgot-password' && <Link to="/login">Back to sign in</Link>}
        {mode === 'reset-password' && <Link to="/login">Back to sign in</Link>}
      </div>
    </div>
  )
}
