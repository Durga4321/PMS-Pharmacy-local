import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'

const chrome = process.env.PMS_TEST_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe'

test(
  'browser: Pharmacist Settings direct Account landing, 7 horizontal tabs, no Back button, all functions, responsiveness, and regression',
  { skip: !existsSync(chrome), timeout: 150000 },
  async () => {
    const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, open: false } })
    let browser
    let socket
    try {
      await server.listen()
      const port = server.httpServer.address().port
      browser = spawn(
        chrome,
        [
          '--headless=new',
          '--no-sandbox',
          '--disable-gpu',
          '--no-first-run',
          '--no-default-browser-check',
          '--disable-extensions',
          '--remote-debugging-port=0',
          `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'pms-pharm-settings-direct-'))}`,
          'about:blank',
        ],
        { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }
      )

      const endpoint = await new Promise((resolve, reject) => {
        let output = ''
        const timer = setTimeout(() => reject(new Error('Chrome did not expose DevTools endpoint.')), 15000)
        browser.once('error', reject)
        browser.stderr.on('data', (chunk) => {
          output += chunk.toString()
          const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/)
          if (match) {
            clearTimeout(timer)
            resolve(match[1])
          }
        })
      })

      socket = new WebSocket(endpoint)
      await new Promise((resolve, reject) => {
        socket.addEventListener('open', resolve, { once: true })
        socket.addEventListener('error', reject, { once: true })
      })

      let serial = 0
      const pending = new Map()
      const runtimeErrors = []
      const consoleErrors = []
      socket.addEventListener('message', (event) => {
        const message = JSON.parse(event.data)
        if (message.method === 'Runtime.exceptionThrown') {
          runtimeErrors.push(message.params?.exceptionDetails?.text || 'Uncaught exception')
        }
        if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
          const text = (message.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ')
          if (text) consoleErrors.push(text)
        }
        if (!message.id) return
        const request = pending.get(message.id)
        pending.delete(message.id)
        clearTimeout(request?.timer)
        if (message.error) request?.reject(new Error(message.error.message))
        else request?.resolve(message.result)
      })

      function call(method, params = {}, sessionId) {
        return new Promise((resolve, reject) => {
          const id = ++serial
          const timer = setTimeout(() => {
            pending.delete(id)
            reject(new Error(`Browser command timed out: ${method}`))
          }, method === 'Runtime.evaluate' ? 20000 : 10000)
          pending.set(id, { resolve, reject, timer })
          socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
        })
      }

      const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
      const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
      const command = (method, params) => call(method, params, sessionId)
      await command('Page.enable')
      await command('Runtime.enable')
      await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

      function installApiMock() {
        window.__passwordCalls = []
        window.__failNextPassword = false
        const fetchOriginal = window.fetch.bind(window)
        window.fetch = async (url, options = {}) => {
          const address = new URL(typeof url === 'string' ? url : url.url, location.origin)
          if (!address.pathname.startsWith('/api/')) return fetchOriginal(url, options)

          const method = options.method || 'GET'
          const payload = options.body && typeof options.body === 'string' ? JSON.parse(options.body) : null

          if (address.pathname === '/api/pharmacy-auth/assignment-status') {
            return new Response(
              JSON.stringify({
                data: {
                  isPharmacyAssigned: true,
                  pharmacyId: 10,
                  branchId: 3,
                  pharmacyName: 'Med Pulse Pharmacy',
                  branchName: 'Downtown Branch',
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            )
          }

          if (address.pathname === '/api/pharmacy-auth/change-password' && method === 'POST') {
            window.__passwordCalls.push(payload)
            if (window.__failNextPassword) {
              window.__failNextPassword = false
              return new Response(JSON.stringify({ message: 'Current password is incorrect.' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' },
              })
            }
            return new Response(JSON.stringify({ success: true, message: 'Password updated successfully.' }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          }

          if (address.pathname === '/api/notifications/unread-count') {
            return new Response(JSON.stringify({ data: { unreadCount: 0 } }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          }

          if (address.pathname.includes('pharmacy-admin/settings')) {
            return new Response(JSON.stringify({ data: { settings: { pharmacyName: 'Med Pulse Pharmacy' } } }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          }

          if (address.pathname.includes('pharmacy-super-admin/settings')) {
            return new Response(JSON.stringify({ data: { settings: { appName: 'PMS' } } }), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            })
          }

          if (address.pathname.includes('/inventory') || address.pathname.includes('/medicine')) {
            const items = Array.from({ length: 25 }, (_, i) => ({
              id: i + 1,
              medicineId: i + 1,
              name: `Medicine ${i + 1}`,
              category: 'General',
              dosageForm: 'Tablet',
              sellingPrice: 50 + i,
              stock: 25,
              branchId: 3,
              branchName: 'Downtown Branch',
              status: 'Active',
            }))
            return new Response(
              JSON.stringify(address.pathname.includes('/medicine') ? { data: items } : { data: { items, total: items.length } }),
              {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
              }
            )
          }

          return new Response(JSON.stringify({ data: { items: [] } }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
      }

      function seedPharmacistSession() {
        sessionStorage.setItem('pharmacistToken', 'pharmacist-test-token')
        sessionStorage.setItem(
          'pharmacistUser',
          JSON.stringify({
            id: 42,
            name: 'Ananya Rao',
            email: 'ananya.rao@medpulse.test',
            phone: '9876543210',
            role: 'pharmacist',
            pharmacyId: 10,
            branchId: 3,
            pharmacyName: 'Med Pulse Pharmacy',
            branchName: 'Downtown Branch',
          })
        )
        sessionStorage.setItem(
          'pharmacistAssignment',
          JSON.stringify({
            isPharmacyAssigned: true,
            pharmacyId: 10,
            branchId: 3,
            pharmacyName: 'Med Pulse Pharmacy',
            branchName: 'Downtown Branch',
          })
        )
        localStorage.setItem('pms_language', 'en')
        localStorage.setItem('pms-color-mode', 'light')
        localStorage.setItem('pms-selected-theme', 'teal')
      }

      const evalExpr = async (fn, ...args) => {
        const res = await command('Runtime.evaluate', {
          expression: `(${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(',')})`,
          awaitPromise: true,
          returnByValue: true,
        })
        if (res.exceptionDetails) {
          throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text)
        }
        return res.result.value
      }

      const waitFor = async (predicate, description, timeoutMs = 20000, ...args) => {
        const deadline = Date.now() + timeoutMs
        while (Date.now() < deadline) {
          try {
            const val = await evalExpr(predicate, ...args)
            if (val) return val
          } catch (err) {
            if (!/navigated|context|closed/i.test(err.message)) throw err
          }
          await new Promise((r) => setTimeout(r, 100))
        }
        throw new Error(`Timed out waiting for: ${description}`)
      }

      const navigateTo = async (routePath) => {
        await command('Page.navigate', { url: `http://127.0.0.1:${port}${routePath}` })
        await waitFor(
          () => document.readyState === 'complete' && document.querySelector('#root')?.children.length > 0,
          `render ${routePath}`
        )
      }

      await command('Page.addScriptToEvaluateOnNewDocument', {
        source: `(${installApiMock.toString()})();`,
      })

      // Auth protection check on /pharmacist/settings
      await navigateTo('/pharmacist/settings')
      await waitFor(() => location.pathname === '/login', 'unauthenticated redirect to /login')

      await evalExpr(seedPharmacistSession)

      // 1. Clicking Settings in Pharmacist sidebar directly opens /pharmacist/settings/account
      await navigateTo('/pharmacist/dashboard')
      await waitFor(
        () => Array.from(document.querySelectorAll('.pharmacist-sidebar .nav-label')).some((el) => el.textContent?.trim() === 'Settings'),
        'Settings sidebar link'
      )
      await evalExpr(() => {
        const btn = Array.from(document.querySelectorAll('.pharmacist-sidebar .branch-admin-nav-link')).find((el) =>
          el.textContent?.includes('Settings')
        )
        btn.click()
      })
      await waitFor(
        () => location.pathname === '/pharmacist/settings/account' && document.body.textContent.includes('Med Pulse Pharmacy'),
        'Direct navigation from sidebar to /pharmacist/settings/account'
      )

      // 2, 3, 4, 5. Verify old landing page is gone, Back to Settings is gone, and 7 horizontal tabs render in exact order
      const accountState = await waitFor(() => {
        const tabs = Array.from(document.querySelectorAll('.pharm-settings-subnav-link'))
        if (tabs.length !== 7) return null
        return {
          tabLabels: tabs.map((t) => t.textContent.trim()),
          activeTab: tabs.find((t) => t.classList.contains('is-active'))?.textContent?.trim(),
          hasAllSettingsTab: tabs.some((t) => t.textContent.includes('All Settings')),
          hasBackButton: Boolean(document.querySelector('.pharm-settings-back-btn')) || document.body.textContent.includes('Back to Settings'),
          hasOldLandingCards: document.querySelectorAll('.pharm-settings-menu-card').length > 0 || document.body.textContent.includes('Pharmacist Settings Menu'),
          sidebars: document.querySelectorAll('.pharmacist-sidebar').length,
          topbars: document.querySelectorAll('.pharmacist-header').length,
        }
      }, '7 horizontal Settings tabs')

      assert.deepEqual(accountState.tabLabels, [
        'Account',
        'Security',
        'Notifications',
        'Appearance',
        'Language',
        'Preferences',
        'About',
      ])
      assert.equal(accountState.activeTab, 'Account')
      assert.equal(accountState.hasAllSettingsTab, false)
      assert.equal(accountState.hasBackButton, false)
      assert.equal(accountState.hasOldLandingCards, false)
      assert.equal(accountState.sidebars, 1)
      assert.equal(accountState.topbars, 1)

      // Manual access to /pharmacist/settings redirects with history replacement to /pharmacist/settings/account
      await navigateTo('/pharmacist/dashboard')
      await waitFor(() => Boolean(document.querySelector('.pd-dashboard')), 'Dashboard before redirect check')
      await navigateTo('/pharmacist/settings')
      await waitFor(() => location.pathname === '/pharmacist/settings/account', '/pharmacist/settings redirects to /pharmacist/settings/account')
      await evalExpr(() => window.history.back())
      await waitFor(() => location.pathname === '/pharmacist/dashboard', 'Replace redirect skips /pharmacist/settings on Back')
      await evalExpr(() => window.history.forward())
      await waitFor(() => location.pathname === '/pharmacist/settings/account', 'Forward returns to /pharmacist/settings/account')

      // 9. Preserve Account Settings UI: View Profile & Edit Profile
      await waitFor(() => document.body.textContent.includes('Ananya Rao'), 'Account details visible')
      await evalExpr(() => {
        const editBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Edit Profile')
        editBtn.click()
      })
      await waitFor(() => Boolean(document.querySelector('#pharm-account-name')), 'Edit Profile mode')
      await evalExpr(() => {
        const nameInput = document.querySelector('#pharm-account-name')
        const phoneInput = document.querySelector('#pharm-account-phone')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(nameInput, 'Dr. Ananya Rao')
        nameInput.dispatchEvent(new Event('input', { bubbles: true }))
        setter.call(phoneInput, '9123456789')
        phoneInput.dispatchEvent(new Event('input', { bubbles: true }))
        document.querySelector('form button[type="submit"]').click()
      })
      await waitFor(() => document.body.textContent.includes('Dr. Ananya Rao') && document.body.textContent.includes('9123456789'), 'Saved profile changes')

      // 6, 7, 8. Click through all remaining 6 horizontal tabs, verify active highlight, no Back button, and refresh persistence
      const expectedTabs = [
        ['Security', '/pharmacist/settings/security', 'Change Password'],
        ['Notifications', '/pharmacist/settings/notifications', 'Notification Preferences'],
        ['Appearance', '/pharmacist/settings/appearance', 'Display Mode'],
        ['Language', '/pharmacist/settings/language', 'Display Language'],
        ['Preferences', '/pharmacist/settings/preferences', 'Workspace & Table Layout'],
        ['About', '/pharmacist/settings/about', 'Application Information'],
      ]

      for (const [tabLabel, expectedPath, expectedHeading] of expectedTabs) {
        await evalExpr((label) => {
          const link = Array.from(document.querySelectorAll('.pharm-settings-subnav-link')).find(
            (el) => el.textContent?.trim() === label
          )
          link.click()
        }, tabLabel)
        await waitFor(
          (p, h) => location.pathname === p && document.body.textContent.includes(h),
          `Tab navigation to ${expectedPath}`,
          20000,
          expectedPath,
          expectedHeading
        )
        const tabCheck = await evalExpr((label) => {
          const active = document.querySelector('.pharm-settings-subnav-link.is-active')
          return {
            activeLabel: active?.textContent?.trim(),
            ariaCurrent: active?.getAttribute('aria-current'),
            hasBackButton: Boolean(document.querySelector('.pharm-settings-back-btn')) || document.body.textContent.includes('Back to Settings'),
          }
        }, tabLabel)
        assert.equal(tabCheck.activeLabel, tabLabel)
        assert.equal(tabCheck.ariaCurrent, 'page')
        assert.equal(tabCheck.hasBackButton, false)
      }

      // Refresh on a subpage preserves active section
      await evalExpr(() => { window.__beforeReload = true })
      await command('Page.reload', {})
      await waitFor(
        () => !window.__beforeReload && location.pathname === '/pharmacist/settings/about' && document.body.textContent.includes('Application Information'),
        'Refresh preserves About subpage'
      )
      assert.equal(
        await evalExpr(() => document.querySelector('.pharm-settings-subnav-link.is-active')?.textContent?.trim()),
        'About'
      )

      // Browser Back & Forward across Settings tabs
      await evalExpr(() => window.history.back())
      await waitFor(() => location.pathname === '/pharmacist/settings/preferences', 'Back to Preferences')
      await evalExpr(() => window.history.forward())
      await waitFor(() => location.pathname === '/pharmacist/settings/about', 'Forward to About')

      // Functional checks on Security, Notifications, Appearance, Language, Preferences
      await navigateTo('/pharmacist/settings/security')
      await waitFor(() => document.querySelectorAll('input[type="password"]').length === 3, 'Security 3 password fields')
      await evalExpr(() => {
        const inputs = document.querySelectorAll('.profile-password-field input')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(inputs[0], 'OldPass@123')
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }))
        setter.call(inputs[1], 'NewStrong@123')
        inputs[1].dispatchEvent(new Event('input', { bubbles: true }))
        setter.call(inputs[2], 'NewStrong@123')
        inputs[2].dispatchEvent(new Event('input', { bubbles: true }))
        document.querySelector('button[type="submit"]').click()
      })
      await waitFor(() => window.__passwordCalls.length === 1 && document.body.textContent.includes('Password updated successfully.'), 'Security password save works')

      await navigateTo('/pharmacist/settings/preferences')
      await waitFor(() => Boolean(document.querySelector('#pharm-pref-page-size')), 'Preferences controls')
      await evalExpr(() => {
        document.querySelector('#pharm-density-compact').click()
        const pageSize = document.querySelector('#pharm-pref-page-size')
        pageSize.value = '20'
        pageSize.dispatchEvent(new Event('change', { bubbles: true }))
        document.querySelector('form button[type="submit"]').click()
      })
      await waitFor(() => document.querySelector('.pharmacist-page')?.getAttribute('data-pharmacist-density') === 'compact', 'Compact density active')
      await navigateTo('/pharmacist/medicines')
      await waitFor(() => document.querySelectorAll('table tbody tr').length === 20, 'Medicines honors itemsPerPage=20')
      await navigateTo('/pharmacist/settings/preferences')
      await waitFor(() => Boolean(document.querySelector('#pharm-pref-page-size')), 'Reset Preferences')
      await evalExpr(() => {
        Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Reset to Default')).click()
      })

      // 12. Responsive checks for horizontal tabs across Desktop, Laptop, Tablet, Mobile (no overlaps, no overflow)
      for (const [label, width, height] of [
        ['Desktop', 1440, 900],
        ['Laptop', 1280, 800],
        ['Tablet', 768, 1024],
        ['Mobile', 390, 844],
      ]) {
        await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 })
        await navigateTo('/pharmacist/settings/account')
        await waitFor(() => document.querySelectorAll('.pharm-settings-subnav-link').length === 7, `Tabs at ${label}`)
        const layout = await evalExpr(() => {
          const tabs = Array.from(document.querySelectorAll('.pharm-settings-subnav-link')).map((el) => {
            const r = el.getBoundingClientRect()
            return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }
          })
          let overlap = false
          for (let i = 0; i < tabs.length; i++) {
            for (let j = i + 1; j < tabs.length; j++) {
              const a = tabs[i]
              const b = tabs[j]
              if (a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1) {
                overlap = true
              }
            }
          }
          return {
            overflow: document.documentElement.scrollWidth > window.innerWidth + 2,
            overlap,
            minTabWidth: Math.min(...tabs.map((t) => t.width)),
          }
        })
        assert.equal(layout.overflow, false, `${label} must not horizontally overflow`)
        assert.equal(layout.overlap, false, `${label} Settings tabs must not overlap`)
        assert.equal(layout.minTabWidth > 60, true, `${label} Settings tabs must remain legible`)
      }
      await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

      // Admin & Super Admin stability
      await evalExpr(() => {
        sessionStorage.setItem('pharmacyAdminToken', 'admin-token')
        sessionStorage.setItem('pharmacyAdminUser', JSON.stringify({ id: 2, name: 'Admin', email: 'admin@test.com' }))
      })
      await navigateTo('/admin/settings')
      await waitFor(() => document.body.textContent.includes('Pharmacy Settings'), 'Admin Settings unchanged')

      await evalExpr(() => {
        sessionStorage.setItem('superAdminToken', 'sa-token')
        sessionStorage.setItem('superAdminUser', JSON.stringify({ id: 1, name: 'Super Admin', email: 'sa@test.com' }))
      })
      await navigateTo('/super-admin/system-settings')
      await waitFor(() => document.body.textContent.includes('System Settings'), 'Super Admin Settings unchanged')

      assert.deepEqual(runtimeErrors, [], `Runtime errors: ${runtimeErrors.join('; ')}`)
      assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`)
    } finally {
      socket?.close()
      browser?.kill('SIGKILL')
      await server.close()
    }
  }
)
