import ChangePasswordForm from '../../../components/ChangePasswordForm'
import SettingsPageShell from './SettingsPageShell'

export default function SecuritySettings() {
  return (
    <SettingsPageShell
      activeId="security"
      title="Security Settings"
      description="Update your pharmacist account password using your current credentials and strong password rules."
      breadcrumb="Pharmacist / Settings / Security Settings"
    >
      <section className="pharm-settings-card">
        <div className="pharm-settings-card-header">
          <div>
            <h3>Change Password</h3>
            <p>Use at least 8 characters with uppercase, lowercase, number, and special character.</p>
          </div>
        </div>

        <ChangePasswordForm
          roleType="pharmacist"
          submitLabel="Save Password"
          submittingLabel="Saving Password..."
          showHeader={false}
          showStrengthIndicator={true}
        />
      </section>
    </SettingsPageShell>
  )
}
