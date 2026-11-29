import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from './auth/authContext.js'
import { supabase } from './lib/supabase.js'
import './dashboard.css'

const currentYear = new Date().getFullYear()

function errorText(error) {
  if (typeof error === 'string') return error
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object' && typeof error.message === 'string') {
    return error.message
  }
  return 'An unexpected error occurred while loading your dashboard.'
}

function mapDashboardRows(rows) {
  const listings = new Map()
  for (const row of rows) {
    let listing = listings.get(row.listing_id)
    if (!listing) {
      listing = {
        id: row.listing_id,
        title: row.title,
        business: row.business,
        location: row.location,
        servings: row.servings,
        pickup_at: row.pickup_at,
        status: row.status,
        food_reservations: [],
      }
      listings.set(row.listing_id, listing)
    }

    if (row.reserved_at) {
      listing.food_reservations.push({
        listing_id: row.listing_id,
        reserved_at: row.reserved_at,
        receiver_name: row.receiver_name,
        receiver_phone: row.receiver_phone,
        receiver_email: row.receiver_email,
        receiver_organization_name: row.receiver_organization_name,
        receiver_organization_verified: row.receiver_organization_verified,
        request_status: row.reservation_status,
        decided_at: row.reservation_decided_at,
      })
    }
  }
  return [...listings.values()]
}

function pickupLabel(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Pickup time to be confirmed'
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function reservationDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export default function Dashboard() {
  const { authLoading, user } = useAuth()
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionNotice, setActionNotice] = useState('')
  const [busyListingId, setBusyListingId] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (authLoading || !user) return undefined
    if (!supabase) return undefined

    let active = true
    supabase
      .rpc('get_owner_food_dashboard')
      .then(({ data, error: queryError }) => {
        if (!active) return
        if (queryError) throw queryError
        setListings(mapDashboardRows(data ?? []))
      })
      .catch((queryError) => {
        if (active) setError(`Could not load your dashboard: ${errorText(queryError)}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [authLoading, reload, user])

  const reservationCount = useMemo(
    () => listings.reduce(
      (count, listing) =>
        count + (listing.food_reservations?.filter((reservation) => reservation.request_status !== 'rejected').length ?? 0),
      0,
    ),
    [listings],
  )
  const pendingRequestCount = useMemo(
    () => listings.reduce(
      (count, listing) =>
        count + (listing.food_reservations?.filter((reservation) => reservation.request_status === 'pending').length ?? 0),
      0,
    ),
    [listings],
  )

  async function decidePickup(listingId, decision) {
    if (!supabase || busyListingId) return
    setBusyListingId(listingId)
    setError('')
    setActionNotice('')
    try {
      const { error: decisionError } = await supabase.rpc('decide_food_reservation', {
        p_listing_id: listingId,
        p_decision: decision,
      })
      if (decisionError) throw decisionError
      setActionNotice(
        decision === 'accepted'
          ? 'Pickup request accepted.'
          : 'Pickup request rejected. The listing is available again.',
      )
      setLoading(true)
      setReload((value) => value + 1)
    } catch (decisionError) {
      setError(`Could not ${decision === 'accepted' ? 'accept' : 'reject'} this pickup: ${errorText(decisionError)}`)
    } finally {
      setBusyListingId('')
    }
  }

  if (authLoading) {
    return <main className="dashboard-loading" role="status">Checking your account…</main>
  }
  if (!user) return <Navigate to="/login?next=dashboard" replace />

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
          <Link className="button button-outline" to="/">Find food</Link>
          <Link className="button button-outline" to="/verify-organization">Verify NGO</Link>
          {user.app_metadata?.role === 'admin' && (
            <Link className="button button-outline" to="/admin/ngo-verifications">Review NGOs</Link>
          )}
        </div>
      </header>

      <main className="dashboard-main">
        <div className="dashboard-heading">
          <div>
            <div className="eyebrow">YOUR SHAREBITE</div>
            <h1>Your sharing dashboard<span>.</span></h1>
            <p>Keep track of your food and coordinate pickups with neighbors.</p>
          </div>
          <Link className="button button-primary" to="/?intent=share">Share food <span aria-hidden="true">+</span></Link>
        </div>

        <div className="dashboard-stats" aria-label="Dashboard summary">
          <article><span>Your listings</span><strong>{loading ? '—' : listings.length}</strong></article>
          <article><span>Reservations</span><strong>{loading ? '—' : reservationCount}</strong></article>
          <article><span>Requests to review</span><strong>{loading ? '—' : pendingRequestCount}</strong></article>
        </div>

        <div className="ngo-dashboard-prompt">
          <div>
            <strong>Represent a registered nonprofit?</strong>
            <span>Submit your organization documents for a private manual review.</span>
          </div>
          <Link className="button button-outline" to="/verify-organization">Verification status</Link>
        </div>

        <div className="dashboard-section-heading">
          <div>
            <h2>Food you’ve shared</h2>
            <p>Receiver contact details are private and visible only to you.</p>
          </div>
          <button
            className="button button-outline"
            type="button"
            onClick={() => {
              setError('')
              setLoading(true)
              setReload((value) => value + 1)
            }}
            disabled={loading}
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {error && <div className="dashboard-error" role="alert">{error}</div>}
        {actionNotice && <div className="dashboard-notice" role="status">{actionNotice}</div>}
        {loading ? (
          <div className="dashboard-empty" role="status">Loading your shared food…</div>
        ) : !error && listings.length === 0 ? (
          <div className="dashboard-empty">
            <h3>No shared food yet</h3>
            <p>Your food listings and their reservations will appear here.</p>
            <Link className="button button-outline" to="/?intent=share">Create your first listing</Link>
          </div>
        ) : (
          <div className="dashboard-listings">
            {listings.map((listing) => {
              const reservations = listing.food_reservations ?? []
              return (
                <article className="dashboard-listing" key={listing.id}>
                  <div className="dashboard-listing-heading">
                    <div>
                      <p className="dashboard-listing-business">{listing.business}</p>
                      <h3>{listing.title}</h3>
                      <p className="dashboard-listing-meta">
                        {listing.location} · {listing.servings} portions · Pickup {pickupLabel(listing.pickup_at)}
                      </p>
                    </div>
                    <span className={`dashboard-badge ${listing.status === 'reserved' ? 'reserved' : listing.status === 'pending' ? 'pending' : ''}`}>
                      {listing.status === 'pending'
                        ? 'Request pending'
                        : listing.status === 'reserved'
                          ? 'Reserved'
                          : 'Available'}
                    </span>
                  </div>

                  <div className="dashboard-reservations">
                    <h4>{reservations.length ? 'Pickup requests' : 'No pickup requests yet'}</h4>
                    {reservations.length ? reservations.map((reservation) => (
                      <div className="receiver-details" key={reservation.listing_id}>
                        {reservation.receiver_name && reservation.receiver_name !== 'ShareBite member' ? (
                          <strong>{reservation.receiver_name}</strong>
                        ) : (
                          <strong>Receiver contact details unavailable</strong>
                        )}
                        {reservation.receiver_phone || reservation.receiver_email ? (
                          <div className="receiver-contact">
                            {reservation.receiver_phone && <a href={`tel:${reservation.receiver_phone.replace(/[^\d+]/g, '')}`}>{reservation.receiver_phone}</a>}
                            {reservation.receiver_email && <a href={`mailto:${reservation.receiver_email}`}>{reservation.receiver_email}</a>}
                          </div>
                        ) : (
                          <p className="receiver-missing-contact">
                            This reservation was made before contact details were collected. New reservations will include them here.
                          </p>
                        )}
                        {reservation.receiver_organization_verified ? (
                          <span className="receiver-ngo-verified">
                            {reservation.receiver_organization_name} · registration documents reviewed
                          </span>
                        ) : (
                          <span className="receiver-ngo-unverified">Not verified as an NGO</span>
                        )}
                        <span className={`reservation-decision ${reservation.request_status}`}>
                          {reservation.request_status === 'pending'
                            ? 'Waiting for your decision'
                            : reservation.request_status === 'rejected'
                              ? 'Request rejected'
                              : 'Pickup accepted'}
                        </span>
                        {reservation.request_status === 'pending' && (
                          <div className="reservation-actions">
                            <button
                              className="button button-outline"
                              type="button"
                              disabled={Boolean(busyListingId)}
                              onClick={() => decidePickup(listing.id, 'rejected')}
                            >
                              {busyListingId === listing.id ? 'Saving…' : 'Reject'}
                            </button>
                            <button
                              className="button button-primary"
                              type="button"
                              disabled={Boolean(busyListingId)}
                              onClick={() => decidePickup(listing.id, 'accepted')}
                            >
                              {busyListingId === listing.id ? 'Saving…' : 'Accept pickup'}
                            </button>
                          </div>
                        )}
                        {reservationDate(reservation.reserved_at) && (
                          <span className="receiver-reserved-at">Reserved {reservationDate(reservation.reserved_at)}</span>
                        )}
                      </div>
                    )) : (
                      <p>When someone reserves this food, their contact details will appear here.</p>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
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
