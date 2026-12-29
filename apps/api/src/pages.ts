/**
 * Pages that the app stores link to. Update the page Privacy when the app or the API
 * stores other data.
 */

import { escapeHtml } from '@accountant-calculator/core'

export type Publisher = { readonly name: string; readonly email: string }

const page = (title: string, body: string): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} | Accountant Calculator</title>
<style>
body { margin: 0; background: #88cfff; color: #0b1d5c; font: 500 1.0625rem/1.55 'Helvetica Neue', Arial, sans-serif }
header { padding: 1.5rem; background: #eaff3d; border-bottom: 2px solid #0b1d5c; font-weight: 800 }
main { max-width: 40rem; padding: 1.5rem }
h1 { font-size: 2.25rem; line-height: 1.1; font-weight: 900; font-style: italic }
h2 { margin: 2rem 0 0.25rem; font-size: 1.1875rem; font-weight: 800 }
p, ul { margin: 0 0 0.75rem }
a { color: inherit }
</style>
</head>
<body><header>Accountant Calculator</header><main><h1>${title}</h1>${body}</main></body>
</html>`

const contact = ({ email }: Publisher): string =>
  `<a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>`

export const privacyPage = (publisher: Publisher): string =>
  page(
    'Privacy',
    `<p>Accountant Calculator is published by ${escapeHtml(publisher.name)}.</p>
<h2>Without an account</h2>
<p>You can use the calculator, the tape and the tools without an account. Your calculations stay on your device.</p>
<h2>With an account</h2>
<p>If you sign in, we store this data to sign you in and to show your calculations on all your devices:</p>
<ul>
<li>Your email address.</li>
<li>The calculations you save, with their names, client names and notes.</li>
<li>When each of your sessions was last used. After a year without use, you are signed out.</li>
</ul>
<p>Sign-in codes are valid for 10 minutes. If you enter your email address but do not complete the sign-in, we delete the address after about a day.</p>
<h2>Technical data</h2>
<p>Our server records the time, address and result of each request, without your email address. It uses your IP address to limit repeated sign-in attempts but does not record it.</p>
<h2>Sharing</h2>
<p>We do not sell your data, show advertising or use tracking. Our hosting provider stores the data for us, and our email provider delivers the sign-in codes.</p>
<h2>Deletion</h2>
<p>Delete your account in the app under Settings. This immediately deletes your email address, your sessions and all your calculations from our database. Backups of our hosting provider can contain them for up to 7 more days.</p>
<h2>Contact</h2>
<p>For questions or a copy of your data, write to ${contact(publisher)}.</p>`,
  )

export const supportPage = (publisher: Publisher): string =>
  page(
    'Support',
    `<p>Write to ${contact(publisher)}. Include what you entered and what you expected.</p>
<h2>Rounding</h2>
<p>Each amount is rounded to the decimal places you select. The total is the sum of the rounded amounts. Change the decimal places and the rounding under Settings.</p>
<h2>Missing calculations on another device</h2>
<p>Sign in with the same email address on both devices, then open Saved. It shows the time of the last sync.</p>
<h2>Changes on two devices</h2>
<p>Both versions are kept. The second one has “(copy)” in its name.</p>`,
  )

export const deleteAccountPage = (publisher: Publisher): string =>
  page(
    'Delete your account',
    `<p>In the app, go to Settings and select “Delete account”. This immediately deletes your email address, your sessions and all calculations in the cloud. Calculations on your device are not deleted.</p>
<p>Without the app, write to ${contact(publisher)} from the email address of the account.</p>`,
  )
