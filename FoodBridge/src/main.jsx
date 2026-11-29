import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import './index.css'
import { AuthProvider } from './auth/AuthProvider.jsx'
import AuthPage from './auth/AuthPage.jsx'
import RecoveryRedirect from './auth/RecoveryRedirect.jsx'
import App from './App.jsx'
import Dashboard from './Dashboard.jsx'
import NgoVerification from './NgoVerification.jsx'
import NgoReviewDashboard from './NgoReviewDashboard.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <HashRouter>
        <RecoveryRedirect />
        <Routes>
          <Route path="/" element={<App />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/verify-organization" element={<NgoVerification />} />
          <Route path="/admin/ngo-verifications" element={<NgoReviewDashboard />} />
          <Route path="/login" element={<AuthPage mode="sign-in" />} />
          <Route path="/signup" element={<AuthPage mode="sign-up" />} />
          <Route path="/forgot-password" element={<AuthPage mode="forgot-password" />} />
          <Route path="/reset-password" element={<AuthPage mode="reset-password" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </HashRouter>
    </AuthProvider>
  </StrictMode>,
)
