import { expect, test } from '@playwright/test'

test('visitor landing page offers login and carries the footer', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Rock Salt Constructions' })).toBeVisible()
  await expect(page.getByText('Built by NxtGen Services')).toBeVisible()
  await page.getByRole('link', { name: /login/i }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByLabel('Email')).toBeVisible()
  await expect(page.getByLabel('Password')).toBeVisible()
})

test('private pages send signed-out visitors to login', async ({ page }) => {
  for (const path of ['/staff', '/client']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/login$/)
  }
})

test('the app is installable: manifest and icons are served', async ({ page, request }) => {
  await page.goto('/')
  const manifest = await request.get('/manifest.webmanifest')
  expect(manifest.ok()).toBe(true)
  const json = await manifest.json()
  expect(json.display).toBe('standalone')
  for (const icon of json.icons) expect((await request.get('/' + icon.src)).ok()).toBe(true)
})
