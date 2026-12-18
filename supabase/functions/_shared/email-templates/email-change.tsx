/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { AuthEmailFrame } from './frame.tsx'

interface EmailChangeEmailProps { siteName: string; oldEmail: string; email: string; newEmail: string; confirmationUrl: string }

export const EmailChangeEmail = ({ oldEmail, newEmail, confirmationUrl }: EmailChangeEmailProps) => (
  <AuthEmailFrame preview="Review and confirm your Drake Fitness email change."
    eyebrow="Account security" heading="Confirm your new email."
    message={`You requested to change the email address on your Drake Fitness account${oldEmail ? ` from ${oldEmail}` : ''}. Confirm the new address below.`}
    detail={{ label: 'New email address', value: newEmail }}
    action={{ label: 'Confirm email change', url: confirmationUrl }}
    note="Didn't request this change? Don't use this link. Sign in directly to Drake Fitness and review your account security." />
)

export default EmailChangeEmail
