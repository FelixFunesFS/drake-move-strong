/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { AuthEmailFrame } from './frame.tsx'

interface ReauthenticationEmailProps { token: string }

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <AuthEmailFrame preview="Your Drake Fitness verification code."
    eyebrow="Identity verification" heading="A quick security check."
    message="Enter this code where Drake Fitness asked you to verify your identity. Keep it private—we'll never ask you to email it to us."
    token={token}
    note="Didn't request a code? Don't share or use it. You can ignore this email." />
)

export default ReauthenticationEmail
