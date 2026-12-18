/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { AuthEmailFrame } from './frame.tsx'

interface InviteEmailProps { siteName: string; siteUrl: string; confirmationUrl: string }

export const InviteEmail = ({ confirmationUrl }: InviteEmailProps) => (
  <AuthEmailFrame preview="Your invitation to Drake Fitness is ready."
    eyebrow="Your invitation" heading="Your place at Drake."
    message="You've been invited to create a Drake Fitness account. Accept your invitation to get started."
    action={{ label: 'Accept my invitation', url: confirmationUrl }}
    note="Not expecting an invitation? You can ignore this email. Accepting an invitation does not purchase a membership or charge you." />
)

export default InviteEmail
