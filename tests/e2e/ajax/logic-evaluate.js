import { test, expect } from '@wordpress/e2e-test-utils-playwright'
import { useGuestAjax, signLogic } from './utils.js'

const { describe } = test

/**
 * tangible_template_logic_evaluate only evaluates rule groups signed by the
 * server.
 *
 * Values (value and value_2) are excluded from the hash as the client can change them,
 * so we need to validate they can't be rendered as valid L&L code
 *
 * @see language/ajax/index.php
 * @see language/logic/hash.php
 */
describe('AJAX permission: tangible_template_logic_evaluate', () => {

  const ajax = useGuestAjax()

  // Signed with value excluded, so any value goes with this hash
  const hash = () =>
    signLogic(
      `[[["field" => "check", "field_2" => "abc", "operand" => "matches_pattern"]]]`,
    )

  const evaluate = async (rule, ruleHash) => {

    const form = {
      action: 'tangible_ajax_tangible_template_logic_evaluate',
      nonce: await ajax.nonce(),
    }

    for (const key in rule) form[`data[rule_groups][0][0][${key}]`] = rule[key]
    if (ruleHash !== undefined) form['data[hash]'] = ruleHash

    const res = await ajax.post(form)
    return res.text()
  }

  const rule = {
    field   : 'check',
    field_2 : 'abc',
    operand : 'matches_pattern',
  }

  test('evaluates signed rules with a value from the client', async () => {

    const body = await evaluate({ ...rule, value: '/^a/' }, hash())

    expect(body).toContain('"success":true')
    expect(body).toContain('"data":true')
  })

  test('rejects unsigned rules', async () => {

    const body = await evaluate({ ...rule, value: '/^a/' })

    expect(body).toContain('"success":false')
    expect(body).toContain('Invalid logic hash')
  })

  test('rejects a changed field', async () => {

    const body = await evaluate({
      ...rule,
      field_2 : 'xyz',
      value   : '/^x/'
    }, hash())

    expect(body).toContain('"success":false')
    expect(body).toContain('Invalid logic hash')
  })

  test('rejects an added rule group', async () => {

    const res = await ajax.post({
      action: 'tangible_ajax_tangible_template_logic_evaluate',
      nonce: await ajax.nonce(),
      'data[hash]': hash(),
      'data[rule_groups][0][0][field]'  : 'check',
      'data[rule_groups][0][0][field_2]': 'abc',
      'data[rule_groups][0][0][operand]': 'matches_pattern',
      'data[rule_groups][1][0][field]'  : 'check',
      'data[rule_groups][1][0][field_2]': 'xyz',
      'data[rule_groups][1][0][operand]': 'is',
    })
    const body = await res.text()

    expect(body).toContain('"success":false')
    expect(body).toContain('Invalid logic hash')
  })

  /**
   * Rendered, the pattern becomes /abc/ and matches. Unrendered, it's an
   * invalid regex ({…} delimiters with junk modifiers) and evaluates to false.
   */
  test('does not render L&L in a matches_pattern value', async () => {

    const body = await evaluate(
      { ...rule, value: '{Format case=lower}/ABC/{/Format}' },
      hash(),
    )

    expect(body).toContain('"success":true')
    expect(body).toContain('"data":false')
  })
})
