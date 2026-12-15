import { Link } from 'react-router-dom'
import SettingsPageShell, { SettingsMenuIcon } from './SettingsPageShell'
import { SETTINGS_MENU_ITEMS } from './pharmacistSettingsStorage'

export default function Settings() {
  return (
    <SettingsPageShell
      activeId="all"
      title="Settings"
      breadcrumb="Pharmacist / Settings"
      isLanding={true}
      headerRight={
        <span className="pharm-settings-count-pill">
          <SettingsMenuIcon name="grid" size={14} />
          <span>{SETTINGS_MENU_ITEMS.length} Settings Categories</span>
        </span>
      }
    >
      <section className="pharm-settings-landing-banner" aria-label="Settings overview">
        <div className="pharm-settings-landing-copy">
          <div className="pharm-settings-landing-icon">
            <SettingsMenuIcon name="grid" size={22} />
          </div>
          <div>
            <h2>Pharmacist Settings Menu</h2>
            <p>
              Select a settings category below to manage your account, security, notifications,
              appearance, language, dashboard preferences, or application details.
            </p>
          </div>
        </div>
      </section>

      <nav className="pharm-settings-menu-grid" aria-label="Pharmacist settings menu">
        {SETTINGS_MENU_ITEMS.map((item) => {
          const isAll = item.id === 'all'
          return (
            <Link
              key={item.id}
              to={item.path}
              className={`pharm-settings-menu-card${isAll ? ' is-current' : ''}`}
              aria-current={isAll ? 'page' : undefined}
            >
              <span className={`pharm-settings-menu-icon accent-${item.accent}`}>
                <SettingsMenuIcon name={item.iconName} size={21} />
              </span>
              <div className="pharm-settings-menu-content">
                <div className="pharm-settings-menu-title-row">
                  <h3>{item.title}</h3>
                  {isAll ? <span className="pharm-settings-menu-badge">Current Menu</span> : null}
                </div>
                <p>{item.description}</p>
              </div>
              <span className="pharm-settings-menu-arrow" aria-hidden="true">
                <SettingsMenuIcon name="chevronRight" size={18} />
              </span>
            </Link>
          )
        })}
      </nav>
    </SettingsPageShell>
  )
}
