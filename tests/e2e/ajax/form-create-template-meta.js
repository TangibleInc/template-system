import { test, expect } from '@wordpress/e2e-test-utils-playwright'
import { useGuestAjax, formLocation, sign } from './utils.js'
import { wp } from '../../wp.js'

const { describe, afterEach } = test

/**
 * Unauthenticated stored XSS through template meta keys.
 *
 * A guest creates post A with a `script` field (stored as the meta the template
 * system prints raw as JavaScript), then post B whose content is
 * `[template id=A]`. Three layers stop it:
 *
 * - The form handler accepts only the field names signed with the form location
 * - The create action refuses template and protected meta keys, even declared
 * - `[template id]` only renders template post types
 *
 * The form page declares the reserved keys as fields, so each spec reaches the
 * layer it covers.
 *
 * @see form/process.php
 * @see form/actions/create.php
 * @see admin/template-post/tag.php
 */
describe('Security: template meta keys via Form create', () => {

  const ajax = useGuestAjax()

  const MARKER = 'xsspoc4b27e0'
  const SCRIPT = `window.${MARKER}=1`

  const readForm = async () => {
    const html = await (
      await ajax.get('/?pagename=e2e-ajax-template-meta-form')
    ).text()

    const nonce = html.match(
      /TangibleAjaxConfig[\s\S]*?"nonce":"([a-f0-9]+)"/,
    )?.[1]
    const forms = html.match(
      /window\.Tangible\.forms\s*=\s*(\[[\s\S]*?\])\s*<\/script>/,
    )?.[1]

    if (!nonce) throw new Error('Tangible ajax nonce not found on the form page')
    if (!forms) throw new Error('window.Tangible.forms not found on the form page')

    const { location, hash } = JSON.parse(forms)[0]
    return { nonce, location, hash }
  }

  // Posts created by the specs, removed after each one
  const created = []

  afterEach(() => {
    if (created.length) wp(`post delete ${created.join(' ')} --force`)
    created.length = 0
  })

  const submit = async (fields, { nonce, location, hash }) => {
    const form = {
      action: 'tangible_ajax_tangible_form_handler',
      nonce,
      'data[hash]': hash,
      ...formLocation(location),
    }
    for (const [key, value] of Object.entries(fields)) {
      form[`data[data][${key}]`] = value
    }

    const result = await (await ajax.post(form)).json()
    if (result.data?.id) created.push(result.data.id)
    return result
  }

  const create = async (fields) => submit(fields, await readForm())

  const metaKeys = (id) =>
    JSON.parse(wp(`post meta list ${id} --format=json`)).map(
      (row) => row.meta_key,
    )

  const createPost = (args) => {
    const id = wp(`post create ${args} --post_status=publish --porcelain`).trim()
    created.push(id)
    return id
  }

  // Opens a post as a cookieless visitor, returns whether the marker script ran
  const visit = async (browser, id) => {
    const guest = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    const page = await guest.newPage()

    try {
      await page.goto(`/?p=${id}`)
      return await page.evaluate((marker) => window[marker], MARKER)
    } finally {
      await guest.close()
    }
  }

  test('script meta planted by a guest does not run through [template id]', async ({
    browser,
  }) => {

    const a = await create({ title: 'Post A', script: SCRIPT })
    expect(a.success).toBe(true)

    const b = await create({
      title: 'Post B',
      content: `[template id=${a.data.id}]`,
    })
    expect(b.success).toBe(true)

    expect(await visit(browser, b.data.id)).toBeFalsy()
  })

  test('the frontend client submits the signed field names', async ({
    browser,
  }) => {

    const value = `client-${Date.now()}`
    const guest = await browser.newContext({
      storageState: { cookies: [], origins: [] },
    })
    const page = await guest.newPage()

    try {
      await page.goto('/?pagename=e2e-ajax-template-meta-form')
      await page.fill('input[name=title]', 'Client')
      await page.fill('input[name=message]', value)
      await page.click('button[type=submit]')
      await expect(page.locator('.tangible-form-success-message')).toBeVisible()
    } finally {
      await guest.close()
    }

    const id = wp(
      `post list --post_type=post --meta_key=message --meta_value=${value} --field=ID`,
    ).trim()
    expect(id).toBeTruthy()
    created.push(id)
  })

  test('fields the form does not render are refused', async () => {

    const result = await create({ message: 'kept', undeclared: 'dropped' })
    expect(result.success).toBe(false)
    expect(result.data?.error).toContain('Invalid form fields')
  })

  test('a field list changed after signing is refused', async () => {

    const form = await readForm()
    form.location.fields.push('undeclared')

    const result = await submit({ undeclared: 'dropped' }, form)
    expect(result.success).toBe(false)
    expect(result.data?.error).toContain('Invalid form location')
  })

  test('a location signed without a field list refuses fields', async () => {

    // A page cached before field names were signed
    const form = await readForm()
    delete form.location.fields
    form.hash = sign(`["template_path"=>"${form.location.template_path}"]`)

    const result = await submit({ message: 'dropped' }, form)
    expect(result.success).toBe(false)
    expect(result.data?.error).toContain('Invalid form fields')
  })

  test('template and protected meta keys are not stored, even declared', async () => {

    const result = await create({
      title: 'Reserved keys',
      message: 'kept',
      script: SCRIPT,
      style_compiled: 'body{display:none}',
      _wp_page_template: 'blank',
    })
    expect(result.success).toBe(true)

    const meta = metaKeys(result.data.id)
    expect(meta).toContain('message')
    for (const key of ['script', 'style_compiled', '_wp_page_template']) {
      expect(meta).not.toContain(key)
    }
  })

  test('[template id] renders template posts only', async ({ browser }) => {

    const post = createPost('--post_type=post --post_title=Regular')
    wp(`post meta update ${post} script "${SCRIPT}"`)

    const template = createPost('--post_type=tangible_template --post_title=Template')
    wp(`post meta update ${template} script "${SCRIPT}"`)

    const regular = createPost(
      `--post_type=post --post_title=Host --post_content="[template id=${post}]"`,
    )
    expect(await visit(browser, regular)).toBeFalsy()

    const allowed = createPost(
      `--post_type=post --post_title=Host --post_content="[template id=${template}]"`,
    )
    expect(await visit(browser, allowed)).toBe(1)
  })
})
