/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { AuthEmailFrame } from './frame.tsx'

interface SignupEmailProps { siteName: string; siteUrl: string; recipient: string; confirmationUrl: string }

export const SignupEmail = ({ recipient, confirmationUrl }: SignupEmailProps) => (
  <AuthEmailFrame preview="Confirm your email to get started with Drake Fitness."
    eyebrow="Welcome to Drake Fitness" heading="Confirm your email."
    message="Thanks for joining us. Confirm your email address to finish setting up your account."
    detail={{ label: 'Your email address', value: recipient }}
    action={{ label: 'Confirm my email', url: confirmationUrl }}
    note="If you didn't create this account, you can ignore this email. No action is needed." />
)

export default SignupEmail
