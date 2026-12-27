import { type Browser, expect, test } from '@playwright/test';

async function signIn(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto('/');
  await page.getByLabel('Email').fill(`${name}@shiftswap.test`);
  await page.getByLabel('Password').fill('password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  return page;
}

test('a shift moves from one worker to another, live on every screen', async ({ browser }) => {
  const maya = await signIn(browser, 'maya');
  const liam = await signIn(browser, 'liam');
  const grace = await signIn(browser, 'grace');
  await liam.getByRole('button', { name: 'Open shifts' }).click();

  await maya.getByRole('button', { name: 'Next week' }).click();
  const shift = maya.getByRole('button', { name: /^Thu .* 2 PM – 10 PM/ });
  await shift.click();
  await maya.getByRole('button', { name: 'Give away' }).click();
  await maya.getByLabel(/Note/).fill('Concert tickets');
  await maya.getByRole('button', { name: 'Post shift' }).click();
  await expect(maya.getByText('Up for trade')).toBeVisible();

  // Nobody reloads their page from here on.
  const offer = liam.getByRole('article').filter({ hasText: 'Concert tickets' });
  await offer.getByRole('button', { name: 'Claim shift' }).click();
  await expect(maya.getByText('Claimed. Waiting for your manager.')).toBeVisible();

  await grace.getByRole('button', { name: 'Approve' }).click();
  await expect(shift).toBeHidden();
  await expect(maya.getByText(/The trade for the Thu .* was approved/)).toBeVisible();

  await liam.getByRole('button', { name: 'Schedule' }).click();
  await liam.getByRole('button', { name: 'Next week' }).click();
  await expect(liam.getByRole('button', { name: /^Thu .* 2 PM – 10 PM/ })).toBeVisible();

  await grace.getByRole('button', { name: 'Audit log' }).click();
  await expect(grace.getByRole('listitem').filter({ hasText: 'Grace Tran approved' })).toBeVisible();
});

test('a worker sees why they cannot take a shift', async ({ browser }) => {
  const maya = await signIn(browser, 'maya');
  await maya.getByRole('button', { name: 'Open shifts' }).click();

  const offer = maya.getByRole('article').filter({ hasText: 'Priya Nair' });
  await expect(offer.getByText('You already have a shift at that time.')).toBeVisible();
  await expect(offer.getByRole('button', { name: 'Claim shift' })).toHaveCount(0);
});

test('a rule change reaches workers right away', async ({ browser }) => {
  const ava = await signIn(browser, 'ava');
  const omar = await signIn(browser, 'omar');
  await ava.getByRole('button', { name: 'Open shifts' }).click();
  const offer = ava.getByRole('article').filter({ hasText: 'Sofia Ramos' });
  await expect(offer.getByText(/limit is 40h/)).toBeVisible();

  await omar.getByRole('button', { name: 'Rules' }).click();
  await omar.getByLabel(/Most hours/).fill('30');
  await omar.getByRole('button', { name: 'Save rules' }).click();

  await expect(offer.getByText(/limit is 30h/)).toBeVisible();
});
