import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../../../components/ToastProvider'
import SettingsPageShell from './SettingsPageShell'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  NOTIFICATION_PREFERENCE_FIELDS,
  getPharmacistNotificationPreferences,
  savePharmacistNotificationPreferences,
} from './pharmacistSettingsStorage'

export default function NotificationSettings() {
  const { showToast } = useToast()
  const [prefs, setPrefs] = useState(getPharmacistNotificationPreferences)
  const [saving, setSaving] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')

  const enabledCount = NOTIFICATION_PREFERENCE_FIELDS.filter((item) => Boolean(prefs[item.key])).length

  function togglePreference(key) {
    setStatusMessage('')
    setPrefs((prev) => ({
      ...prev,
      [key]: !prev[key],
    }))
  }

  function handleSave(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const saved = savePharmacistNotificationPreferences(prefs)
      setPrefs(saved)
      const msg = 'Notification preferences saved in this browser.'
      setStatusMessage(msg)
      showToast(msg)
    } finally {
      setSaving(false)
    }
  }

  function handleReset() {
    const reset = savePharmacistNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES)
    setPrefs(reset)
    const msg = 'Notification preferences reset to defaults.'
    setStatusMessage(msg)
    showToast(msg)
  }

  return (
    <SettingsPageShell
      activeId="notifications"
      title="Notifications"
      description="Manage local browser notification preferences for your Pharmacist Console categories."
      breadcrumb="Pharmacist / Settings / Notifications"
    >
      <form className="pharm-settings-card" onSubmit={handleSave}>
        <div className="pharm-settings-card-header">
          <div>
            <h3>Notification Preferences ({enabledCount} of {NOTIFICATION_PREFERENCE_FIELDS.length} enabled)</h3>
            <p>Toggle individual alert categories and save your local preferences.</p>
          </div>
          <Link to="/pharmacist/notifications" className="pharm-settings-btn-secondary">
            Open Notifications Inbox
          </Link>
        </div>

        <div className="pharm-settings-toggle-list">
          {NOTIFICATION_PREFERENCE_FIELDS.map((item) => {
            const inputId = `pharm-notif-${item.key}`
            const checked = Boolean(prefs[item.key])
            return (
              <div key={item.key} className="pharm-settings-toggle-row">
                <div className="pharm-settings-toggle-copy">
                  <label htmlFor={inputId}>{item.label}</label>
                  <p>{item.description}</p>
                </div>
                <label className="pharm-switch">
                  <input
                    id={inputId}
                    type="checkbox"
                    checked={checked}
                    onChange={() => togglePreference(item.key)}
                  />
                  <span className="pharm-switch-slider" />
                </label>
              </div>
            )
          })}
        </div>

        {statusMessage ? (
          <div className="pharm-settings-feedback is-success" role="status" style={{ marginTop: '14px' }}>
            {statusMessage}
          </div>
        ) : null}

        <div className="pharm-settings-actions-bar">
          <p className="pharm-settings-note">
            Stored locally per pharmacist in this browser; server-side notification delivery is controlled by your administrator.
          </p>
          <div className="pharm-settings-actions-group">
            <button
              type="button"
              className="pharm-settings-btn-secondary"
              onClick={handleReset}
            >
              Reset to Default
            </button>
            <button type="submit" className="pharm-settings-btn-primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </div>
      </form>
    </SettingsPageShell>
  )
}
