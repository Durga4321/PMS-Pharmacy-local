import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createServer } from 'vite'

const chrome = process.env.PMS_TEST_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe'

test(
  'browser: all 24 Pharmacist Settings functions, responsiveness, and Pharmacist/Admin/SuperAdmin regression',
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
          `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'pms-pharm-settings-full-'))}`,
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

      const waitFor = async (predicate, description, timeoutMs = 20000) => {
        const deadline = Date.now() + timeoutMs
        while (Date.now() < deadline) {
          try {
            const val = await evalExpr(predicate)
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

      // Auth protection check
      await navigateTo('/pharmacist/settings')
      await waitFor(() => location.pathname === '/login', 'unauthenticated redirect to /login')

      await evalExpr(seedPharmacistSession)

      // 1. Settings Menu navigation & landing page isolation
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
      await waitFor(() => location.pathname === '/pharmacist/settings', 'open /pharmacist/settings')

      const landing = await waitFor(() => {
        const cards = Array.from(document.querySelectorAll('.pharm-settings-menu-card'))
        if (cards.length < 8) return null
        return {
          titles: cards.map((c) => c.querySelector('h3')?.textContent?.trim()),
          passwordInputs: document.querySelectorAll('input[type="password"]').length,
          switches: document.querySelectorAll('.pharm-switch').length,
          sidebars: document.querySelectorAll('.pharmacist-sidebar').length,
          topbars: document.querySelectorAll('.pharmacist-header').length,
        }
      }, '8 Settings menu cards')
      assert.deepEqual(landing.titles, [
        'All Settings',
        'Account Settings',
        'Security Settings',
        'Notifications',
        'Appearance',
        'Language',
        'Dashboard Preferences',
        'About & Application Information',
      ])
      assert.equal(landing.passwordInputs, 0)
      assert.equal(landing.switches, 0)
      assert.equal(landing.sidebars, 1)
      assert.equal(landing.topbars, 1)

      // 2, 3, 4. Account Settings — View Profile, Edit Profile, Validation, Persistence
      await evalExpr(() => {
        document.querySelector('a[href="/pharmacist/settings/account"]').click()
      })
      await waitFor(() => location.pathname === '/pharmacist/settings/account' && document.body.textContent.includes('Med Pulse Pharmacy'), 'Account page')
      await evalExpr(() => {
        const editBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Edit Profile')
        editBtn.click()
      })
      await waitFor(() => Boolean(document.querySelector('#pharm-account-name')), 'Edit Profile form')
      // Invalid short name validation
      await evalExpr(() => {
        const input = document.querySelector('#pharm-account-name')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, 'A')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        document.querySelector('form button[type="submit"]').click()
      })
      await waitFor(() => document.body.textContent.includes('at least 2 characters'), 'Account validation message')
      // Valid save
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

      // 5, 6, 7, 8. Security Settings — Inputs, independent Show/Hide, Validation, Strength, API error & success
      await navigateTo('/pharmacist/settings/security')
      await waitFor(() => document.querySelectorAll('input[type="password"]').length === 3, 'Security 3 password fields')
      // Empty submit validation
      await evalExpr(() => document.querySelector('button[type="submit"]').click())
      await waitFor(() => document.querySelectorAll('.field-error-msg').length === 3, 'Empty password validation errors')
      // Independent show/hide toggles
      await evalExpr(() => {
        const toggles = document.querySelectorAll('.profile-password-toggle')
        toggles[0].click()
        toggles[2].click()
      })
      const toggleTypes = await evalExpr(() =>
        Array.from(document.querySelectorAll('.profile-password-field input')).map((i) => i.type)
      )
      assert.deepEqual(toggleTypes, ['text', 'password', 'text'])
      // Mismatch validation + strength check
      await evalExpr(() => {
        const inputs = document.querySelectorAll('.profile-password-field input')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(inputs[0], 'OldPass@123')
        inputs[0].dispatchEvent(new Event('input', { bubbles: true }))
        setter.call(inputs[1], 'NewStrong@123')
        inputs[1].dispatchEvent(new Event('input', { bubbles: true }))
        setter.call(inputs[2], 'Mismatch@123')
        inputs[2].dispatchEvent(new Event('input', { bubbles: true }))
        document.querySelector('button[type="submit"]').click()
      })
      await waitFor(() => document.body.textContent.includes('Passwords do not match.'), 'Confirm password mismatch error')
      assert.match(await evalExpr(() => document.querySelector('.pharm-password-strength')?.textContent || ''), /Strong/)
      // API error response rendered inline
      await evalExpr(() => {
        window.__failNextPassword = true
        const inputs = document.querySelectorAll('.profile-password-field input')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(inputs[2], 'NewStrong@123')
        inputs[2].dispatchEvent(new Event('input', { bubbles: true }))
        document.querySelector('button[type="submit"]').click()
      })
      await waitFor(() => document.body.textContent.includes('Current password is incorrect.'), 'API error displayed')
      // API success response
      await evalExpr(() => document.querySelector('button[type="submit"]').click())
      await waitFor(() => document.body.textContent.includes('Password updated successfully.'), 'API success displayed')

      // 9, 10, 11. Notifications — All 8 toggles, Save, Refresh persistence, Reset to Default
      await navigateTo('/pharmacist/settings/notifications')
      await waitFor(() => document.querySelectorAll('.pharm-switch input[type="checkbox"]').length === 8, '8 notification toggles')
      await evalExpr(() => {
        document.querySelector('#pharm-notif-newPrescriptions').click()
        document.querySelector('#pharm-notif-lowStock').click()
        document.querySelector('#pharm-notif-returnNotifications').click()
        document.querySelector('form button[type="submit"]').click()
      })
      await waitFor(() => document.body.textContent.includes('5 of 8 enabled'), 'Enabled count updated')
      await evalExpr(() => { window.__beforeReload = true })
      await command('Page.reload', {})
      await waitFor(
        () => !window.__beforeReload && Boolean(document.querySelector('#pharm-notif-lowStock')),
        'Notifications reloaded'
      )
      const persistedNotifs = await evalExpr(() => [
        document.querySelector('#pharm-notif-newPrescriptions').checked,
        document.querySelector('#pharm-notif-lowStock').checked,
        document.querySelector('#pharm-notif-returnNotifications').checked,
        document.querySelector('#pharm-notif-paymentNotifications').checked,
      ])
      assert.deepEqual(persistedNotifs, [false, false, false, true])
      // Reset to Default
      await evalExpr(() => {
        const resetBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Reset to Default'))
        resetBtn.click()
      })
      await waitFor(() => document.body.textContent.includes('8 of 8 enabled'), 'Reset notification defaults')

      // 12, 13, 14. Appearance — Light Mode, Dark Mode, persistence across navigation & refresh, Reset
      await navigateTo('/pharmacist/settings/appearance')
      await waitFor(() => document.querySelectorAll('.pharm-mode-option').length === 3, 'Appearance modes')
      await evalExpr(() => {
        Array.from(document.querySelectorAll('.pharm-mode-option')).find((b) => b.textContent?.includes('Dark Mode')).click()
      })
      await waitFor(() => document.documentElement.dataset.pmsColorMode === 'dark', 'Dark mode active')
      await navigateTo('/pharmacist/dashboard')
      await waitFor(() => document.documentElement.dataset.pmsColorMode === 'dark', 'Dark mode persists across pages')
      await navigateTo('/pharmacist/settings/appearance')
      await waitFor(() => Boolean(document.querySelector('.pharm-theme-preview-box')), 'Appearance back')
      await evalExpr(() => {
        Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Reset to Default')).click()
      })
      await waitFor(() => document.documentElement.dataset.pmsColorMode === 'light', 'Reset to Light Mode')

      // 15, 16. Language — Dropdown works, Save persists across refresh
      await navigateTo('/pharmacist/settings/language')
      await waitFor(() => Boolean(document.querySelector('#pharm-lang-select')), 'Language dropdown')
      await evalExpr(() => {
        const select = document.querySelector('#pharm-lang-select')
        select.value = 'te'
        select.dispatchEvent(new Event('change', { bubbles: true }))
        document.querySelector('form button[type="submit"]').click()
      })
      await evalExpr(() => { window.__beforeReload = true })
      await command('Page.reload', {})
      await waitFor(
        () => !window.__beforeReload && Boolean(document.querySelector('#pharm-lang-select')),
        'Language reloaded'
      )
      assert.equal(await evalExpr(() => localStorage.getItem('pms_language')), 'te')
      // Restore English
      await evalExpr(() => {
        const select = document.querySelector('#pharm-lang-select')
        select.value = 'en'
        select.dispatchEvent(new Event('change', { bubbles: true }))
        document.querySelector('form button[type="submit"]').click()
      })
      await waitFor(() => localStorage.getItem('pms_language') === 'en', 'Language restored to English')

      // 17, 18, 19. Dashboard Preferences — Dropdowns, Radio buttons, Save, Persistence, Actual Effect on Medicines & Dashboard, Reset
      await navigateTo('/pharmacist/settings/preferences')
      await waitFor(() => Boolean(document.querySelector('#pharm-pref-page-size')), 'Preferences controls')
      await evalExpr(() => {
        document.querySelector('#pharm-density-compact').click()
        const pageSize = document.querySelector('#pharm-pref-page-size')
        pageSize.value = '20'
        pageSize.dispatchEvent(new Event('change', { bubbles: true }))
        document.querySelector('#pharm-pref-showGreetingCard').click()
        document.querySelector('form button[type="submit"]').click()
      })
      await waitFor(() => document.querySelector('.pharmacist-page')?.getAttribute('data-pharmacist-density') === 'compact', 'Compact density active')
      // Verify Medicines uses itemsPerPage = 20 (shows 20 rows out of 25!)
      await navigateTo('/pharmacist/medicines')
      await waitFor(() => document.querySelectorAll('table tbody tr').length === 20, 'Medicines honors itemsPerPage=20')
      // Verify Dashboard honors showGreetingCard = false
      await navigateTo('/pharmacist/dashboard')
      await waitFor(() => Boolean(document.querySelector('.pd-dashboard')), 'Dashboard loaded')
      assert.equal(await evalExpr(() => document.querySelectorAll('.dashboard-greeting-card').length), 0, 'Greeting banner hidden when toggled off')
      // Reset Dashboard Preferences
      await navigateTo('/pharmacist/settings/preferences')
      await waitFor(() => Boolean(document.querySelector('#pharm-pref-page-size')), 'Preferences reload')
      await evalExpr(() => {
        Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Reset to Default')).click()
      })
      await waitFor(() => document.querySelector('.pharmacist-page')?.getAttribute('data-pharmacist-density') === 'comfortable', 'Preferences reset')

      // 20, 21, 22, 23, 24. About, Back to Settings, Direct URL, Refresh, Browser Back/Forward
      await navigateTo('/pharmacist/settings/about')
      await waitFor(() => document.body.textContent.includes('Application Information'), 'About page')
      await evalExpr(() => document.querySelector('.pharm-settings-back-btn').click())
      await waitFor(() => location.pathname === '/pharmacist/settings', 'Back to Settings')
      await evalExpr(() => window.history.back())
      await waitFor(() => location.pathname === '/pharmacist/settings/about', 'Browser Back')
      await evalExpr(() => window.history.forward())
      await waitFor(() => location.pathname === '/pharmacist/settings', 'Browser Forward')

      // 25. Responsive checks (Tablet 768px & Mobile 390px)
      for (const [label, width, height] of [['Tablet', 768, 1024], ['Mobile', 390, 844]]) {
        await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 })
        await navigateTo('/pharmacist/settings')
        const overflow = await evalExpr(() => document.documentElement.scrollWidth > window.innerWidth + 2)
        assert.equal(overflow, false, `${label} Settings landing should have no horizontal overflow`)
      }
      await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })

      // 26. Regression check on remaining Pharmacist modules + Admin + Super Admin
      for (const route of [
        '/pharmacist/dispensing',
        '/pharmacist/bills',
        '/pharmacist/returns',
        '/pharmacist/reports',
        '/pharmacist/notifications',
        '/pharmacist/profile',
      ]) {
        await navigateTo(route)
        await waitFor(() => document.querySelector('#root')?.children.length > 0, `Regression ${route}`)
      }

      await evalExpr(() => {
        sessionStorage.setItem('pharmacyAdminToken', 'admin-token')
        sessionStorage.setItem('pharmacyAdminUser', JSON.stringify({ id: 2, name: 'Admin', email: 'admin@test.com' }))
      })
      await navigateTo('/admin/settings')
      await waitFor(() => document.body.textContent.includes('Pharmacy Settings'), 'Admin Settings')

      await evalExpr(() => {
        sessionStorage.setItem('superAdminToken', 'sa-token')
        sessionStorage.setItem('superAdminUser', JSON.stringify({ id: 1, name: 'Super Admin', email: 'sa@test.com' }))
      })
      await navigateTo('/super-admin/system-settings')
      await waitFor(() => document.body.textContent.includes('System Settings'), 'Super Admin Settings')

      assert.deepEqual(runtimeErrors, [], `Runtime errors: ${runtimeErrors.join('; ')}`)
      assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`)
    } finally {
      socket?.close()
      browser?.kill('SIGKILL')
      await server.close()
    }
  }
)
