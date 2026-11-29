import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from './auth/authContext.js'
import { supabase } from './lib/supabase.js'
import './App.css'
import './oceanTheme.css'

const initialListings = [
  {
    id: 1,
    title: 'Seasonal harvest bowls',
    business: 'The Green Table',
    location: 'Indiranagar · 1.2 km',
    servings: 8,
    time: 'Pickup by 2:30 PM',
    category: 'Ready meals',
    image:
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=85',
    imageAlt: 'Colorful bowl of fresh vegetables',
  },
  {
    id: 2,
    title: 'Fresh sourdough loaves',
    business: 'Sunday Bakehouse',
    location: 'Domlur · 2.4 km',
    servings: 6,
    time: 'Pickup by 4:00 PM',
    category: 'Bakery',
    image:
      'https://images.unsplash.com/photo-1549931319-a545dcf3bc73?auto=format&fit=crop&w=900&q=85',
    imageAlt: 'Freshly baked artisan bread',
  },
  {
    id: 3,
    title: 'Farm-fresh produce box',
    business: 'Little Acre Market',
    location: 'Jeevan Bima Nagar · 3 km',
    servings: 10,
    time: 'Pickup by 5:30 PM',
    category: 'Produce',
    image:
      'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=85',
    imageAlt: 'Fresh greens and vegetables',
  },
  {
    id: 4,
    title: 'Wholesome lunch plates',
    business: 'Kindred Kitchen',
    location: 'Koramangala · 3.8 km',
    servings: 5,
    time: 'Pickup by 1:45 PM',
    category: 'Ready meals',
    image:
      'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85',
    imageAlt: 'A plated, freshly prepared meal',
  },
  {
    id: 5,
    title: 'A little box of pastries',
    business: 'Flour & Fern',
    location: 'Ulsoor · 4.1 km',
    servings: 4,
    time: 'Pickup by 6:00 PM',
    category: 'Bakery',
    image:
      'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=85',
    imageAlt: 'Golden pastries ready to share',
  },
]

const categories = ['All food', 'Ready meals', 'Bakery', 'Produce']
const currentYear = new Date().getFullYear()
const listingImages = {
  'Ready meals':
    'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=900&q=85',
  Bakery:
    'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=85',
  Produce:
    'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=85',
}
const listingColumns =
  'id,title,business,location,servings,pickup_at,category,status,created_at,contact_name,contact_phone,contact_email'

function mapFoodListing(row) {
  const pickupDate = new Date(row.pickup_at)
  const pickupLabel = Number.isNaN(pickupDate.getTime())
    ? 'Pickup time to be confirmed'
    : `Pickup by ${new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(pickupDate)}`
  return {
    id: row.id,
    title: row.title,
    business: row.business,
    location: row.location,
    servings: row.servings,
    time: pickupLabel,
    category: row.category,
    contactName: row.contact_name,
    contactPhone: row.contact_phone,
    contactEmail: row.contact_email,
    image: listingImages[row.category] ?? listingImages['Ready meals'],
    imageAlt: `${row.category} food available to share`,
    reservationStatus: row.status,
    reserved: row.status !== 'available',
  }
}

function errorText(error) {
  if (typeof error === 'string') return error
  if (error instanceof Error && error.message) return error.message
  if (error && typeof error === 'object') {
    const details = ['message', 'details', 'hint', 'code']
      .map((key) => error[key])
      .filter((value) => typeof value === 'string' && value.trim())
    if (details.length) return [...new Set(details)].join(' · ')
  }
  return 'An unexpected error occurred while contacting Supabase.'
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  )
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  )
}

function App() {
  const { authLoading, isConfigured, sessionError, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [listings, setListings] = useState(isConfigured ? [] : initialListings)
  const [listingsLoading, setListingsLoading] = useState(isConfigured)
  const [listingsError, setListingsError] = useState('')
  const [category, setCategory] = useState('All food')
  const [query, setQuery] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [reservationTarget, setReservationTarget] = useState(null)
  const [reservationBusy, setReservationBusy] = useState(false)
  const [notice, setNotice] = useState(location.state?.authNotice ?? '')

  async function refreshListings() {
    if (!supabase) return
    setListingsLoading(true)
    setListingsError('')
    try {
      const { data, error } = await supabase
        .from('food_listings')
        .select(listingColumns)
        .gt('pickup_at', new Date().toISOString())
        .order('created_at', { ascending: false })
      if (error) throw error
      setListings((data ?? []).map(mapFoodListing))
    } catch (error) {
      setListingsError(`Could not load food listings: ${errorText(error)}`)
    } finally {
      setListingsLoading(false)
    }
  }

  useEffect(() => {
    if (!supabase) return undefined
    let active = true
    supabase
      .from('food_listings')
      .select(listingColumns)
      .gt('pickup_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) {
          setListingsError(`Could not load food listings: ${errorText(error)}`)
        } else {
          setListings((data ?? []).map(mapFoodListing))
        }
      })
      .catch((error) => {
        if (active) setListingsError(`Could not load food listings: ${errorText(error)}`)
      })
      .finally(() => {
        if (active) setListingsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const filteredListings = useMemo(() => {
    const searchTerm = query.trim().toLowerCase()
    return listings.filter((listing) => {
      const matchesCategory =
        category === 'All food' || listing.category === category
      const matchesSearch =
        !searchTerm ||
        `${listing.title} ${listing.business} ${listing.location}`
          .toLowerCase()
          .includes(searchTerm)
      return matchesCategory && matchesSearch
    })
  }, [category, listings, query])
  const donationDialogOpen = user && (modalOpen || searchParams.get('intent') === 'share')

  function closeDonationModal() {
    setModalOpen(false)
    if (searchParams.has('intent')) {
      const nextParams = new URLSearchParams(searchParams)
      nextParams.delete('intent')
      setSearchParams(nextParams, { replace: true })
    }
  }

  function openDonationModal() {
    if (!isConfigured) {
      navigate('/login')
      return
    }
    if (!user) {
      navigate('/login?next=share')
      return
    }
    setModalOpen(true)
  }

  async function handleSignOut() {
    if (!supabase) return
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      setNotice('You have signed out.')
    } catch (error) {
      setNotice(`Could not sign out: ${errorText(error)}`)
    }
  }

  function reserveFood(id) {
    const listing = listings.find((item) => item.id === id)
    if (!listing || listing.reserved) return
    if (!isConfigured || !supabase) {
      navigate('/login')
      return
    }
    if (!user) {
      setNotice('Sign in to reserve food.')
      navigate('/login')
      return
    }

    setReservationTarget(listing)
  }

  function closeReservationModal() {
    if (!reservationBusy) setReservationTarget(null)
  }

  async function confirmReservation(event) {
    event.preventDefault()
    if (!supabase || !user || !reservationTarget) return
    const formData = new FormData(event.currentTarget)
    const field = (name) => String(formData.get(name) ?? '').trim()
    const receiverName = field('receiverName')
    const receiverPhone = field('receiverPhone')
    const receiverEmail = field('receiverEmail')

    if (
      !receiverName ||
      receiverName.length > 80 ||
      !/^[+\d][\d\s()-]{6,19}$/.test(receiverPhone)
    ) {
      setNotice('Enter your name and a valid phone number so the food sharer can coordinate pickup.')
      return
    }

    setReservationBusy(true)
    try {
      const { error } = await supabase.rpc('reserve_food_listing', {
        p_listing_id: reservationTarget.id,
        p_receiver_name: receiverName,
        p_receiver_phone: receiverPhone,
        p_receiver_email: receiverEmail || null,
      })
      if (error) throw error
    } catch (error) {
      if (errorText(error).includes('listing_unavailable')) {
        await refreshListings()
        setReservationTarget(null)
        setNotice('This pickup is no longer available.')
      } else {
        setNotice(`Could not reserve this food: ${errorText(error)}`)
      }
      return
    } finally {
      setReservationBusy(false)
    }

    setListings((current) =>
      current.map((item) =>
        item.id === reservationTarget.id
          ? { ...item, reserved: true, reservationStatus: 'pending' }
          : item,
      ),
    )
    const reservedTitle = reservationTarget.title
    setReservationTarget(null)
    setNotice(`${reservedTitle} request sent. The food sharer must accept before pickup is confirmed.`)
  }

  async function addDonation(event) {
    event.preventDefault()
    const form = event.currentTarget
    if (!supabase || !user) {
      closeDonationModal()
      navigate('/login?next=share')
      return
    }
    const formData = new FormData(form)
    const field = (name) => String(formData.get(name) ?? '').trim()
    const title = field('title')
    const business = field('business')
    const location = field('location')
    const servings = Number(formData.get('servings'))
    const pickup = field('pickup')
    const foodCategory = field('category')
    const contactName = field('contactName')
    const contactPhone = field('contactPhone')
    const contactEmail = field('contactEmail')
    const pickupAt = new Date(pickup)

    if (
      !title ||
      !business ||
      !location ||
      !contactName ||
      !contactPhone ||
      !Number.isInteger(servings) ||
      servings < 1 ||
      !pickup ||
      Number.isNaN(pickupAt.getTime()) ||
      pickupAt <= new Date() ||
      !/^[+\d][\d\s()-]{6,19}$/.test(contactPhone)
    ) {
      setNotice('Add valid listing details and choose a future pickup time.')
      return
    }

    try {
      const { data, error } = await supabase
        .from('food_listings')
        .insert({
          title,
          business,
          location,
          servings,
          pickup_at: pickupAt.toISOString(),
          category: foodCategory,
          contact_name: contactName,
          contact_phone: contactPhone,
          contact_email: contactEmail || null,
          owner_id: user.id,
        })
        .select(listingColumns)
        .single()
      if (error) throw error

      setListings((current) => [mapFoodListing(data), ...current])
      setCategory('All food')
      setQuery('')
      closeDonationModal()
      setNotice('Your food listing is live. Thanks for sharing a meal!')
      form.reset()
    } catch (error) {
      setNotice(`Could not publish this listing: ${errorText(error)}`)
    }
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="brand" href="#home" aria-label="ShareBite home">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 36 36">
              <path d="M7 17h22c-.7 7-4.8 11-11 11S7.7 24 7 17Z" />
              <path d="M11 13c0-2 2-2 2-4m5 4c0-2 2-2 2-4m4 4c0-2 2-2 2-4" />
            </svg>
          </span>
          <span>share<span className="brand-accent">bite</span></span>
        </a>
        <nav className="main-nav" aria-label="Main navigation">
          <a className="nav-active" href="#food">Find food</a>
          <a href="#how-it-works">How it works</a>
          <a href="#impact">Our impact</a>
        </nav>
        <div className="header-actions">
          {authLoading ? (
            <span className="account-email">Checking account…</span>
          ) : user ? (
            <>
              <span className="account-email" title={user.email}>
                {user.user_metadata?.full_name || user.email}
              </span>
              <Link className="button button-text header-signin" to="/dashboard">Dashboard</Link>
              <button className="button button-text header-signin" onClick={handleSignOut}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link className="button button-text header-signin" to="/login">Sign in</Link>
              <Link className="button button-outline header-signup" to="/signup">Sign up</Link>
            </>
          )}
          <button className="button button-outline header-cta" onClick={openDonationModal}>
            Share food <span aria-hidden="true">+</span>
          </button>
        </div>
      </header>

      {sessionError && (
        <div className="session-error" role="alert">
          Could not restore your sign-in session: {sessionError}
        </div>
      )}

      <main id="home">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> GOOD FOOD, PASSED ON</div>
            <h1>A little less waste.<br /><span>A lot more good.</span></h1>
            <p className="hero-description">
              Great food deserves to be enjoyed. Find a meal nearby, or share
              what you have with someone who needs it.
            </p>
            <div className="hero-actions">
              <a className="button button-primary" href="#food">
                Find food near me <ArrowIcon />
              </a>
              <button className="button button-text" onClick={openDonationModal}>
                I have food to share
              </button>
            </div>
            <div className="neighbor-note">
              <span className="avatar-stack" aria-hidden="true">
                <span>R</span><span>M</span><span>A</span>
              </span>
              <span><strong>Good things happen together.</strong><br />Join your neighborhood food community.</span>
            </div>
          </div>
          <div className="hero-visual">
            <img
              className="hero-image"
              src="https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1300&q=90"
              alt="A table filled with a shared meal"
            />
            <div className="hero-image-shade" />
            <div className="hero-caption"><span className="caption-icon">♡</span><span>Good food is better<br />when it's shared.</span></div>
            <div className="floating-note"><span className="floating-check">✓</span><span><strong>Fresh food,</strong><br />right around the corner</span></div>
          </div>
          <div className="hero-stamp" aria-hidden="true"><span>GOOD FOOD</span><span>GOES AROUND</span><b>✳</b></div>
        </section>

        <section className="impact-strip" id="impact" aria-label="Community impact">
          <div><strong>2,400<span>+</span></strong><span>meals shared</span></div>
          <div><strong>180</strong><span>local food partners</span></div>
          <div><strong>1,100<span>kg</span></strong><span>food kept in good hands</span></div>
          <p>Every meal makes<br />a difference <span aria-hidden="true">↗</span></p>
        </section>

        <section className="food-section" id="food">
          <div className="section-heading">
            <div>
              <div className="eyebrow">GOOD FOOD, CLOSE BY</div>
              <h2>On the table today<span>.</span></h2>
              <p>Discover delicious food looking for a good home.</p>
            </div>
            <div className="location-pill"><PinIcon /><span>Indiranagar, Bengaluru</span><span className="location-chevron">⌄</span></div>
          </div>

          <div className="listing-controls">
            <div className="category-tabs" role="group" aria-label="Filter by food type">
              {categories.map((item) => (
                <button
                  className={category === item ? 'category-tab selected' : 'category-tab'}
                  key={item}
                  onClick={() => setCategory(item)}
                  aria-pressed={category === item}
                >
                  {item}
                </button>
              ))}
            </div>
            <label className="search-box">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></svg>
              <input
                type="search"
                placeholder="Search food or place"
                aria-label="Search food or place"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <kbd>/</kbd>
            </label>
          </div>

          {listingsError && (
            <div className="listing-error" role="alert">
              <span>{listingsError}</span>
              <button className="button button-outline" onClick={refreshListings}>Try again</button>
            </div>
          )}
          <div className="listing-grid">
            {listingsLoading ? (
              <div className="empty-state" role="status">Finding food near you…</div>
            ) : listingsError ? null : filteredListings.map((listing) => (
              <article className="food-card" key={listing.id}>
                <div className="card-image-wrap">
                  <img src={listing.image} alt={listing.imageAlt} loading="lazy" />
                  <span className="category-badge">{listing.category}</span>
                  <button className="favorite-button" aria-label={`Save ${listing.title}`} onClick={() => setNotice(`${listing.title} added to your saved food.`)}>♡</button>
                </div>
                <div className="card-content">
                  <div className="card-business">{listing.business}</div>
                  <h3>{listing.title}</h3>
                  <div className="card-meta"><span><PinIcon />{listing.location}</span><span>{listing.servings} portions</span></div>
                  {(listing.contactName || listing.contactPhone || listing.contactEmail) && (
                    <div className="card-contact" aria-label="Contact details">
                      {listing.contactName && <span>Contact: {listing.contactName}</span>}
                      {listing.contactPhone && <a href={`tel:${listing.contactPhone.replace(/[^\d+]/g, '')}`}>{listing.contactPhone}</a>}
                      {listing.contactEmail && <a href={`mailto:${listing.contactEmail}`}>{listing.contactEmail}</a>}
                    </div>
                  )}
                  <div className="card-footer">
                    <span className="pickup-time"><span className="time-dot" />{listing.time}</span>
                    <button
                      className={listing.reserved ? 'reserve-button reserved' : 'reserve-button'}
                      onClick={() => reserveFood(listing.id)}
                      disabled={listing.reserved}
                    >
                      {listing.reservationStatus === 'pending'
                        ? 'Pending approval'
                        : listing.reserved
                          ? 'Reserved'
                          : 'I’ll take it'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
            {!listingsLoading && !listingsError && filteredListings.length === 0 && (
              <div className="empty-state">
                <span aria-hidden="true">🥕</span>
                <h3>No bites found just yet</h3>
                <p>Try a different search or category. New food is added every day.</p>
                <button className="button button-outline" onClick={() => { setQuery(''); setCategory('All food') }}>Show all food</button>
              </div>
            )}
          </div>
          <p className="listing-footnote">Pickup is arranged directly with the food partner. Please bring a reusable bag when you can.</p>
        </section>

        <section className="how-section" id="how-it-works">
          <div className="how-intro">
            <div className="eyebrow">SIMPLE AS SHARING</div>
            <h2>Good food finds<br />a good home<span>.</span></h2>
            <p>Whether you have a little extra or need a little help, there’s a place for you here.</p>
          </div>
          <div className="steps">
            <article><span className="step-number">01</span><div className="step-icon">⌕</div><h3>Find a little good</h3><p>Browse fresh, free food from people and places near you.</p></article>
            <article><span className="step-number">02</span><div className="step-icon">♡</div><h3>Request a portion</h3><p>The food sharer confirms your pickup before it is reserved.</p></article>
            <article><span className="step-number">03</span><div className="step-icon">✳</div><h3>Pass it on</h3><p>Share extra food and help make your community stronger.</p></article>
          </div>
        </section>

        <section className="share-banner">
          <div><div className="eyebrow">HAVE A LITTLE EXTRA?</div><h2>Someone nearby would love it.</h2><p>Share surplus food from your kitchen, shop, or community.</p></div>
          <button className="button button-light" onClick={openDonationModal}>List food to share <ArrowIcon /></button>
          <span className="banner-sparkle" aria-hidden="true">✳</span>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#home"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 36 36"><path d="M7 17h22c-.7 7-4.8 11-11 11S7.7 24 7 17Z" /><path d="M11 13c0-2 2-2 2-4m5 4c0-2 2-2 2-4m4 4c0-2 2-2 2-4" /></svg></span><span>share<span className="brand-accent">bite</span></span></a>
        <span>Good food, shared with care.</span>
        <span>© {currentYear} ShareBite Community</span>
      </footer>

      {notice && (
        <div className="toast" role="status">
          <span className="toast-check">✓</span><span>{notice}</span>
          <button onClick={() => setNotice('')} aria-label="Dismiss notification">×</button>
        </div>
      )}

      {donationDialogOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDonationModal() }}>
          <section className="donation-modal" role="dialog" aria-modal="true" aria-labelledby="donation-title">
            <button className="modal-close" onClick={closeDonationModal} aria-label="Close form">×</button>
            <div className="eyebrow">PASS THE GOOD ON</div>
            <h2 id="donation-title">Share food with your neighbors.</h2>
            <p className="modal-intro">Tell the community what you have. Your listing will appear on today’s food board.</p>
            <form onSubmit={addDonation}>
              <label>What are you sharing?<input name="title" placeholder="e.g. Fresh vegetable soup" required maxLength="70" /></label>
              <div className="form-row">
                <label>Your shop or kitchen<input name="business" placeholder="e.g. Sunny Side Cafe" required maxLength="60" /></label>
                <label>Food type<select name="category" defaultValue="Ready meals"><option>Ready meals</option><option>Bakery</option><option>Produce</option></select></label>
              </div>
              <div className="form-row">
                <label>Pickup area<input name="location" placeholder="Neighborhood" required maxLength="60" /></label>
                <label>Portions<input name="servings" type="number" min="1" max="500" placeholder="e.g. 8" required /></label>
              </div>
              <div className="form-row">
                <label>Contact name<input name="contactName" placeholder="Name for pickup" required maxLength="60" /></label>
                <label>Phone number<input name="contactPhone" type="tel" placeholder="+91 98765 43210" required maxLength="20" /></label>
              </div>
              <label>Contact email <span className="optional-label">(optional)</span><input name="contactEmail" type="email" placeholder="you@example.com" maxLength="100" /></label>
              <label>Pickup date and time<input name="pickup" type="datetime-local" required /></label>
              <button className="button button-primary submit-button" type="submit">Post food listing <ArrowIcon /></button>
              <p className="form-note">Only list food that’s safe, fresh, and ready to be enjoyed.</p>
            </form>
          </section>
        </div>
      )}

      {reservationTarget && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeReservationModal()
          }}
        >
          <section className="donation-modal reservation-modal" role="dialog" aria-modal="true" aria-labelledby="reservation-title">
            <button className="modal-close" onClick={closeReservationModal} aria-label="Close form" disabled={reservationBusy}>×</button>
            <div className="eyebrow">ARRANGE YOUR PICKUP</div>
            <h2 id="reservation-title">Reserve {reservationTarget.title}.</h2>
            <p className="modal-intro">
              Share your contact details with {reservationTarget.business}. They must accept your request before pickup is confirmed.
            </p>
            <form onSubmit={confirmReservation}>
              <label>
                Your name
                <input
                  name="receiverName"
                  autoComplete="name"
                  defaultValue={user?.user_metadata?.full_name ?? ''}
                  required
                  maxLength="80"
                />
              </label>
              <label>
                Phone number
                <input name="receiverPhone" type="tel" autoComplete="tel" placeholder="+91 98765 43210" required maxLength="20" />
              </label>
              <label>
                Email <span className="optional-label">(optional)</span>
                <input name="receiverEmail" type="email" autoComplete="email" defaultValue={user?.email ?? ''} maxLength="254" />
              </label>
              <button className="button button-primary submit-button" type="submit" disabled={reservationBusy}>
                {reservationBusy ? 'Reserving…' : 'Confirm reservation'} {!reservationBusy && <ArrowIcon />}
              </button>
              <p className="form-note">Your details are shared only with the food sharer for review and pickup coordination.</p>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

export default App
