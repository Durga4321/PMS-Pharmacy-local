import { getPharmacistAssignedBranch, getTenantScope } from '../../../config/api'

export const SETTINGS_MENU_ITEMS = [
  {
    id: 'all',
    title: 'All Settings',
    shortLabel: 'All Settings',
    description: 'Browse all Pharmacist Console configuration categories and quick navigation links.',
    path: '/pharmacist/settings',
    iconName: 'grid',
    accent: 'teal',
  },
  {
    id: 'account',
    title: 'Account Settings',
    shortLabel: 'Account',
    description: 'View and update your pharmacist profile details, contact number, and assigned branch.',
    path: '/pharmacist/settings/account',
    iconName: 'user',
    accent: 'teal',
  },
  {
    id: 'security',
    title: 'Security Settings',
    shortLabel: 'Security',
    description: 'Change your account password and review password strength requirements.',
    path: '/pharmacist/settings/security',
    iconName: 'shield',
    accent: 'blue',
  },
  {
    id: 'notifications',
    title: 'Notifications',
    shortLabel: 'Notifications',
    description: 'Control prescription, stock, expiry, payment, return, and system alert preferences.',
    path: '/pharmacist/settings/notifications',
    iconName: 'bell',
    accent: 'rose',
  },
  {
    id: 'appearance',
    title: 'Appearance',
    shortLabel: 'Appearance',
    description: 'Choose Light Mode, Dark Mode, System Default, and preview your console theme.',
    path: '/pharmacist/settings/appearance',
    iconName: 'palette',
    accent: 'cyan',
  },
  {
    id: 'language',
    title: 'Language',
    shortLabel: 'Language',
    description: 'Select your preferred supported display language for Pharmacist Console screens.',
    path: '/pharmacist/settings/language',
    iconName: 'globe',
    accent: 'emerald',
  },
  {
    id: 'preferences',
    title: 'Dashboard Preferences',
    shortLabel: 'Preferences',
    description: 'Customize default landing page, table density, items per page, and dashboard widgets.',
    path: '/pharmacist/settings/preferences',
    iconName: 'sliders',
    accent: 'purple',
  },
  {
    id: 'about',
    title: 'About & Application Information',
    shortLabel: 'About',
    description: 'Inspect application identity, version details, pharmacist console info, and support.',
    path: '/pharmacist/settings/about',
    iconName: 'info',
    accent: 'amber',
  },
]

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  newPrescriptions: true,
  pendingPrescriptions: true,
  medicineStock: true,
  lowStock: true,
  expiryAlerts: true,
  paymentNotifications: true,
  returnNotifications: true,
  systemNotifications: true,
}

export const NOTIFICATION_PREFERENCE_FIELDS = [
  {
    key: 'newPrescriptions',
    label: 'New Prescription Notifications',
    description: 'Notify when new doctor prescriptions arrive for verification and dispensing.',
  },
  {
    key: 'pendingPrescriptions',
    label: 'Pending Prescription Alerts',
    description: 'Highlight prescriptions waiting in the pending dispensing queue.',
  },
  {
    key: 'medicineStock',
    label: 'Medicine Stock Alerts',
    description: 'Show updates on branch inventory levels and restock activity.',
  },
  {
    key: 'lowStock',
    label: 'Low Stock Notifications',
    description: 'Alert when medicines drop below the configured branch reorder threshold.',
  },
  {
    key: 'expiryAlerts',
    label: 'Expiry Notifications',
    description: 'Warn about medicine batches approaching or past their expiration date.',
  },
  {
    key: 'paymentNotifications',
    label: 'Payment Notifications',
    description: 'Notify on completed bill payments, Cashfree settlements, and payment updates.',
  },
  {
    key: 'returnNotifications',
    label: 'Return Notifications',
    description: 'Receive alerts for customer medicine returns and refund processing.',
  },
  {
    key: 'systemNotifications',
    label: 'General System Notifications',
    description: 'Receive announcements and operational notices from your pharmacy administration.',
  },
]

export const LANDING_PAGE_OPTIONS = [
  { value: '/pharmacist/dashboard', label: 'Pharmacist Dashboard' },
  { value: '/pharmacist/dispensing', label: 'Dispensing Workspace' },
  { value: '/pharmacist/medicines', label: 'Medicines Inventory' },
  { value: '/pharmacist/bills', label: 'Bills & Payments' },
  { value: '/pharmacist/returns', label: 'Returns' },
  { value: '/pharmacist/reports', label: 'Reports & Audit' },
  { value: '/pharmacist/notifications', label: 'Notifications' },
]

export const ITEMS_PER_PAGE_OPTIONS = [10, 20, 25, 50]

export const DEFAULT_DASHBOARD_PREFERENCES = {
  defaultLandingPage: '/pharmacist/dashboard',
  tableDensity: 'comfortable',
  itemsPerPage: 10,
  showGreetingCard: true,
  showQuickActions: true,
  autoRefreshDashboard: true,
  highlightUrgentAlerts: true,
}

export function readStoredJsonSafe(key) {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(key) || localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function pharmacistScopedKey(baseKey) {
  const scope = typeof getTenantScope === 'function' ? getTenantScope() : 'default'
  const user = readStoredJsonSafe('pharmacistUser') || {}
  const userKey = String(user.id || user.userId || user._id || user.email || 'pharmacist')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
  return `${baseKey}_${scope}_${userKey}`
}

function readScopedPreference(baseKey, fallback) {
  if (typeof window === 'undefined') return { ...fallback }
  const key = pharmacistScopedKey(baseKey)
  try {
    const raw = localStorage.getItem(key) || sessionStorage.getItem(key)
    if (!raw) return { ...fallback }
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      return { ...fallback, ...parsed }
    }
  } catch {
    // Fall back to defaults when storage is malformed or blocked.
  }
  return { ...fallback }
}

function writeScopedPreference(baseKey, value) {
  if (typeof window === 'undefined') return
  const key = pharmacistScopedKey(baseKey)
  const serialized = JSON.stringify(value)
  try {
    localStorage.setItem(key, serialized)
    sessionStorage.setItem(key, serialized)
  } catch {
    // Ignore quota or storage restriction errors cleanly.
  }
}

export function getPharmacistNotificationPreferences() {
  return readScopedPreference('pms_pharmacist_notifications', DEFAULT_NOTIFICATION_PREFERENCES)
}

export function savePharmacistNotificationPreferences(prefs) {
  const normalized = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    ...Object.fromEntries(
      Object.keys(DEFAULT_NOTIFICATION_PREFERENCES).map((key) => [key, Boolean(prefs?.[key])])
    ),
  }
  writeScopedPreference('pms_pharmacist_notifications', normalized)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pms:pharmacist-notification-prefs-updated', { detail: normalized }))
  }
  return normalized
}

export function getPharmacistDashboardPreferences() {
  const stored = readScopedPreference('pms_pharmacist_dashboard_prefs', DEFAULT_DASHBOARD_PREFERENCES)
  const validLanding = LANDING_PAGE_OPTIONS.some((opt) => opt.value === stored.defaultLandingPage)
    ? stored.defaultLandingPage
    : DEFAULT_DASHBOARD_PREFERENCES.defaultLandingPage
  const density = stored.tableDensity === 'compact' ? 'compact' : 'comfortable'
  const numericPageSize = Number(stored.itemsPerPage)
  const itemsPerPage = ITEMS_PER_PAGE_OPTIONS.includes(numericPageSize)
    ? numericPageSize
    : DEFAULT_DASHBOARD_PREFERENCES.itemsPerPage

  return {
    defaultLandingPage: validLanding,
    tableDensity: density,
    itemsPerPage,
    showGreetingCard: stored.showGreetingCard !== false,
    showQuickActions: stored.showQuickActions !== false,
    autoRefreshDashboard: stored.autoRefreshDashboard !== false,
    highlightUrgentAlerts: stored.highlightUrgentAlerts !== false,
  }
}

export function savePharmacistDashboardPreferences(prefs) {
  const validLanding = LANDING_PAGE_OPTIONS.some((opt) => opt.value === prefs?.defaultLandingPage)
    ? prefs.defaultLandingPage
    : DEFAULT_DASHBOARD_PREFERENCES.defaultLandingPage
  const density = prefs?.tableDensity === 'compact' ? 'compact' : 'comfortable'
  const numericPageSize = Number(prefs?.itemsPerPage)
  const itemsPerPage = ITEMS_PER_PAGE_OPTIONS.includes(numericPageSize)
    ? numericPageSize
    : DEFAULT_DASHBOARD_PREFERENCES.itemsPerPage

  const normalized = {
    defaultLandingPage: validLanding,
    tableDensity: density,
    itemsPerPage,
    showGreetingCard: prefs?.showGreetingCard !== false,
    showQuickActions: prefs?.showQuickActions !== false,
    autoRefreshDashboard: prefs?.autoRefreshDashboard !== false,
    highlightUrgentAlerts: prefs?.highlightUrgentAlerts !== false,
  }
  writeScopedPreference('pms_pharmacist_dashboard_prefs', normalized)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('pms:pharmacist-preferences-updated', { detail: normalized }))
  }
  return normalized
}

export function resetPharmacistDashboardPreferences() {
  return savePharmacistDashboardPreferences(DEFAULT_DASHBOARD_PREFERENCES)
}

export function getPharmacistProfileDetails() {
  const user = readStoredJsonSafe('pharmacistUser') || {}
  const assignment = readStoredJsonSafe('pharmacistAssignment') || {}
  const overrides = readScopedPreference('pms_pharmacist_profile_override', {})
  const assignedBranch = getPharmacistAssignedBranch()
  const pharmacySettings = readStoredJsonSafe('pharmacySettings') || {}

  const name =
    overrides.name ||
    user.name ||
    user.fullName ||
    assignment.pharmacistName ||
    assignment.name ||
    'Pharmacist'
  const email = user.email || assignment.email || ''
  const phone =
    overrides.phone ||
    user.phone ||
    user.mobileNumber ||
    user.phoneNumber ||
    assignment.phone ||
    assignment.mobileNumber ||
    ''
  const role = 'Pharmacist'
  const assignedPharmacy =
    assignedBranch.pharmacyName ||
    assignment.pharmacyName ||
    assignment.pharmacy?.name ||
    user.pharmacyName ||
    pharmacySettings.pharmacyName ||
    'Not Assigned'
  const assignedBranchName =
    assignedBranch.branchName ||
    assignedBranch.name ||
    assignment.branchName ||
    assignment.branchLocation ||
    assignment.branch?.name ||
    user.branchName ||
    'Not Assigned'

  return {
    name: String(name || 'Pharmacist').trim(),
    email: String(email || '').trim(),
    phone: String(phone || '').trim(),
    role,
    assignedPharmacy: String(assignedPharmacy || 'Not Assigned').trim(),
    assignedBranch: String(assignedBranchName || 'Not Assigned').trim(),
    pharmacyId: assignedBranch.pharmacyId || assignment.pharmacyId || user.pharmacyId || '',
    branchId: assignedBranch.branchId || assignment.branchId || user.branchId || '',
  }
}

export function savePharmacistProfileDetails({ name, phone }) {
  const cleanName = String(name || '').trim()
  const cleanPhone = String(phone || '').trim()
  const override = {
    ...(cleanName ? { name: cleanName } : {}),
    phone: cleanPhone,
    updatedAt: new Date().toISOString(),
  }
  writeScopedPreference('pms_pharmacist_profile_override', override)

  if (typeof window !== 'undefined') {
    for (const store of [sessionStorage, localStorage]) {
      try {
        const raw = store.getItem('pharmacistUser')
        if (!raw) continue
        const parsed = JSON.parse(raw)
        if (parsed && typeof parsed === 'object') {
          const updated = {
            ...parsed,
            ...(cleanName ? { name: cleanName, fullName: cleanName } : {}),
            phone: cleanPhone,
            mobileNumber: cleanPhone,
          }
          store.setItem('pharmacistUser', JSON.stringify(updated))
        }
      } catch {
        // Ignore storage errors.
      }
    }
    window.dispatchEvent(new CustomEvent('pms:settings-updated', { detail: override }))
  }

  return getPharmacistProfileDetails()
}

export function getAppBrandAndVersionInfo() {
  let appName = 'PMS'
  let appVersion = ''
  let supportEmail = ''
  let supportPhone = ''
  try {
    const directName = localStorage.getItem('pms_app_name') || sessionStorage.getItem('pms_app_name')
    const sysRaw = localStorage.getItem('pms_system_settings') || sessionStorage.getItem('pms_system_settings')
    const sys = sysRaw ? JSON.parse(sysRaw) : {}
    if (directName && directName.trim()) appName = directName.trim()
    else if (sys?.appName && String(sys.appName).trim()) appName = String(sys.appName).trim()
    if (sys?.version) appVersion = String(sys.version).trim()

    const pharmSettings = readStoredJsonSafe('pharmacySettings') || {}
    supportEmail = pharmSettings.email || pharmSettings.emailAddress || sys?.senderEmail || ''
    supportPhone = pharmSettings.phone || pharmSettings.phoneNumber || ''
  } catch {
    // Use defaults.
  }

  if (!appVersion && typeof import.meta !== 'undefined' && import.meta.env?.VITE_APP_VERSION) {
    appVersion = String(import.meta.env.VITE_APP_VERSION).trim()
  }

  return {
    appName,
    appVersion,
    supportEmail: String(supportEmail || '').trim(),
    supportPhone: String(supportPhone || '').trim(),
  }
}
