import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from './authContext.js'

export default function RecoveryRedirect() {
  const { recoveryPending } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (recoveryPending && location.pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true })
    }
  }, [location.pathname, navigate, recoveryPending])

  return null
}
