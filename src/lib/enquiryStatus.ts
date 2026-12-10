export type EnquiryDisposition = 'new' | 'handled' | 'contacted' | 'spam' | 'test';
export function handledStatus(source: 'website' | 'chat'): EnquiryDisposition {
  return source === 'website' ? 'handled' : 'contacted';
}
export function excludedEnquiry(status: string) { return status === 'spam' || status === 'test'; }