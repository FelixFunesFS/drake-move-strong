/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { AuthEmailFrame } from './frame.tsx'

interface RecoveryEmailProps { siteName: string; confirmationUrl: string }

export const RecoveryEmail = ({ confirmationUrl }: RecoveryEmailProps) => (
  <AuthEmailFrame preview="Choose a new password for your Drake Fitness account."
    eyebrow="Account recovery" heading="Reset your password."
    message="We received a request to reset your Drake Fitness password. Use the secure link below to choose a new one."
    action={{ label: 'Choose a new password', url: confirmationUrl }}
    note="Didn't request a reset? Ignore this email. Your password stays the same unless you complete the reset." />
)

export default RecoveryEmail
