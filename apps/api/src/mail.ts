import { createTransport } from 'nodemailer'
import type { SendCode } from './accounts.ts'

export const createMailer = (url: string, from: string): SendCode => {
  const transport = createTransport(url)
  return async (email, code) => {
    await transport.sendMail({
      from,
      to: email,
      subject: `${code} is your Accountant Calculator code`,
      text: `Your Accountant Calculator sign-in code:\n\n${code}\n\nValid for 10 minutes. If you did not request it, ignore this email.\n`,
    })
  }
}
