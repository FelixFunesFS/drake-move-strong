/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'
import { Body, Head, Html, Preview } from 'npm:@react-email/components@0.0.22'
import { authenticationEmailContent, EMAIL_STYLE, type AuthenticationEmailParts } from '../emailDesign.ts'

export function AuthEmailFrame({ preview, ...parts }: AuthenticationEmailParts & { preview: string }) {
  return <Html lang="en" dir="ltr">
    <Head><style>{`@media only screen and (max-width:600px){.auth-pad{padding-left:24px!important;padding-right:24px!important}.auth-title{font-size:29px!important;line-height:37px!important}.auth-code{font-size:28px!important;letter-spacing:4px!important}}`}</style></Head>
    <Preview>{preview}</Preview>
    <Body style={{ margin: 0, padding: 0, backgroundColor: '#ffffff', fontFamily: EMAIL_STYLE.font, WebkitTextSizeAdjust: '100%' }}>
      <div dangerouslySetInnerHTML={{ __html: authenticationEmailContent(parts) }} />
    </Body>
  </Html>
}
