import { Link } from 'react-router-dom'
import PharmacistLayout from '../PharmacistLayout'
import { SETTINGS_MENU_ITEMS } from './pharmacistSettingsStorage'
import './Settings.css'

export function SettingsMenuIcon({ name, size = 20 }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.9',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  }

  switch (name) {
    case 'user':
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 20a8 8 0 0 1 16 0" />
        </svg>
      )
    case 'shield':
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z" />
          <path d="m9.5 12 1.8 1.8 3.5-3.6" />
        </svg>
      )
    case 'bell':
      return (
        <svg {...props}>
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      )
    case 'palette':
      return (
        <svg {...props}>
          <path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" />
          <circle cx="13.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="17.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="7" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      )
    case 'globe':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18" />
          <path d="M12 3a14 14 0 0 1 3.5 9A14 14 0 0 1 12 21a14 14 0 0 1-3.5-9A14 14 0 0 1 12 3Z" />
        </svg>
      )
    case 'sliders':
      return (
        <svg {...props}>
          <line x1="4" y1="6" x2="20" y2="6" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="18" x2="20" y2="18" />
          <circle cx="9" cy="6" r="2" fill="currentColor" />
          <circle cx="15" cy="12" r="2" fill="currentColor" />
          <circle cx="10" cy="18" r="2" fill="currentColor" />
        </svg>
      )
    case 'info':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="16" x2="12" y2="11" />
          <circle cx="12" cy="8" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      )
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
        </svg>
      )
  }
}

export default function SettingsPageShell({
  activeId = 'account',
  title,
  description,
  breadcrumb,
  hideSectionIntro = false,
  hideLayoutHeading = false,
  headerRight = null,
  customHeader = null,
  children,
}) {
  const headerAction = headerRight ? (
    <div className="pharm-settings-header-actions">{headerRight}</div>
  ) : null

  return (
    <PharmacistLayout
      activeLabel="Settings"
      title={hideLayoutHeading ? '' : title}
      subtitle={hideLayoutHeading ? '' : (breadcrumb || `Pharmacist / Settings / ${title}`)}
      headerAction={hideLayoutHeading ? null : headerAction}
    >
      <div className="pharm-settings-shell">
        {customHeader ? customHeader(headerAction) : null}

        <nav className="pharm-settings-subnav" aria-label="Settings navigation">
          {SETTINGS_MENU_ITEMS.map((item) => {
            const isActive = item.id === activeId
            return (
              <Link
                key={item.id}
                to={item.path}
                className={`pharm-settings-subnav-link${isActive ? ' is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                <SettingsMenuIcon name={item.iconName} size={15} />
                <span>{item.shortLabel}</span>
              </Link>
            )
          })}
        </nav>

        {description && !hideSectionIntro ? (
          <div className="pharm-settings-section-intro">
            <div className="pharm-settings-section-intro-icon">
              <SettingsMenuIcon
                name={SETTINGS_MENU_ITEMS.find((i) => i.id === activeId)?.iconName || 'user'}
                size={20}
              />
            </div>
            <div>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
          </div>
        ) : null}

        <div className="pharm-settings-body">{children}</div>
      </div>
    </PharmacistLayout>
  )
}
