/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { AuthEmailFrame } from './frame.tsx'

interface MagicLinkEmailProps { siteName: string; confirmationUrl: string }

export const MagicLinkEmail = ({ confirmationUrl }: MagicLinkEmailProps) => (
  <AuthEmailFrame preview="Your secure Drake Fitness sign-in link."
    eyebrow="Secure sign-in" heading="Welcome back."
    message="Use your personal sign-in link to return to Drake Fitness. No password needed."
    action={{ label: 'Sign in to Drake Fitness', url: confirmationUrl }}
    note="Only use this link if you requested it, and don't forward it to anyone. If you didn't request it, you can ignore this email." />
)

export default MagicLinkEmail
