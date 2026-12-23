import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import DesignPreview from './DesignPreview'
import StatsPreview from './StatsPreview'
import HotelSetupPage from './HotelSetupPage'
import SidebarPreview from './SidebarPreview'
import LayoutReview from './LayoutReview'
import RegistrationPage from './RegistrationPage'
import LoginPage from './LoginPage'
import ForgotPasswordPage from './ForgotPasswordPage'
import ResetPasswordPage from './ResetPasswordPage'
import AccountPage from './AccountPage'
import '@fontsource-variable/inter'
import './index.css'

function currentPage() {
  if (location.pathname === '/') return AccountPage
  if (/^\/login\/?$/.test(location.pathname)) return LoginPage
  if (/^\/account\/?$/.test(location.pathname)) return AccountPage
  if (/^\/register\/?$/.test(location.pathname)) return RegistrationPage
  if (/^\/forgot-password\/?$/.test(location.pathname)) return ForgotPasswordPage
  if (/^\/reset-password\/?$/.test(location.pathname)) return ResetPasswordPage
  if (import.meta.env.DEV) {
    if (/^\/design\/statistics\/?$/.test(location.pathname)) return StatsPreview
    if (location.pathname === '/design/health/') return App
    if (/^\/design\/add-room\/?$/.test(location.pathname)) return () => <SidebarPreview addRoom />
    if (/^\/design\/room-types\/?$/.test(location.pathname)) return () => <SidebarPreview roomTypes />
    if (/^\/design\/hotel-setup\/?$/.test(location.pathname)) return () => <HotelSetupPage preview />
    if (/^\/design\/reset-password\/?$/.test(location.pathname)) return () => <ResetPasswordPage preview />
    if (/^\/design\/forgot-password\/?$/.test(location.pathname)) return () => <ForgotPasswordPage preview />
    if (/^\/design\/login\/?$/.test(location.pathname)) return () => <LoginPage preview />
    if (/^\/design\/register\/?$/.test(location.pathname)) return () => <RegistrationPage preview />
    if (/^\/design\/layout\/?$/.test(location.pathname)) return LayoutReview
    if (/^\/design\/sidebar\/?$/.test(location.pathname)) return SidebarPreview
    if (/^\/design\/?$/.test(location.pathname)) return DesignPreview
  }
  return AccountPage
}

const Page = currentPage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
