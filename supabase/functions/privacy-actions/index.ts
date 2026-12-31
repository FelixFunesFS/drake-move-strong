// Account deletion requests: a member asks; an admin completes or declines. Data export needs no service (see export_member_data).
import { authenticatedUser, database, endpoint, json, z } from '../_shared/billing.ts';
import { sendOpsAlert } from '../_shared/opsAlerts.ts';
import { deliverQueuedMessages } from '../_shared/outbox.ts';
import { createStripeClient } from '../_shared/stripe.ts';

const uuid = z.string().uuid();
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('request_deletion'), reason: z.string().trim().max(500).optional() }),
  z.object({ action: z.literal('process_deletion'), requestId: uuid }),
  z.object({ action: z.literal('decline_deletion'), requestId: uuid, note: z.string().trim().min(5).max(500) }),
  z.object({ action: z.literal('admin_delete'), userId: uuid, reason: z.string().trim().min(5).max(500) }),
]);
type Db = ReturnType<typeof database>;
const escapeHtml = (value: string) => value.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] as string));
const LIVE_STATUSES = ['active', 'past_due', 'pending', 'paused'];

async function requireAdmin(db: Db, userId: string) {
  const { data, error } = await db.rpc('has_role', { _user_id: userId, _role: 'admin' });
  if (error) throw error;
  if (!data) throw new Error('Admin access required');
}

/**
 * Order matters and every step can be repeated: stop billing, close the sign-in, then remove the personal details.
 * The request stays open until the last step succeeds, so a failure part-way is finished by choosing Complete again.
 * The account row itself is kept: payments, credit history and attendance are linked to it and must be retained.
 */
async function completeDeletion(db: Db, actorId: string, requestId: string) {
  const { data: request, error } = await db.from('account_requests').select('id,user_id,status').eq('id', requestId).maybeSingle();
  if (error) throw error;
  if (!request) throw new Error('This request no longer exists.');
  if (request.status === 'completed') return { completed: true };
  if (request.status !== 'requested') throw new Error('This request was already handled. Refresh and try again.');
  if (request.user_id === actorId) throw new Error('You cannot delete the account you are signed in with.');
  const { data: staff, error: staffError } = await db.from('user_roles').select('role').eq('user_id', request.user_id).in('role', ['admin', 'coach', 'front_desk']).limit(1);
  if (staffError) throw staffError;
  if (staff?.length) throw new Error("Remove this person's staff access before deleting their account.");

  const { data: memberships, error: membershipError } = await db.from('memberships').select('environment,stripe_subscription_id')
    .eq('user_id', request.user_id).not('stripe_subscription_id', 'is', null).in('status', LIVE_STATUSES);
  if (membershipError) throw membershipError;
  for (const membership of memberships ?? []) {
    if (membership.environment !== 'sandbox' && membership.environment !== 'live') continue;
    try { await createStripeClient(membership.environment).subscriptions.cancel(membership.stripe_subscription_id as string); }
    catch (cause) {
      if ((cause as { code?: string }).code === 'resource_missing') continue; // already cancelled with the provider
      console.error('Subscription cancel failed during deletion:', cause instanceof Error ? cause.message : cause);
      throw new Error('The membership could not be cancelled with the payment provider, so nothing was deleted. Try again in a few minutes.');
    }
  }

  const locked = await db.auth.admin.updateUserById(request.user_id, {
    email: `deleted-${request.user_id}@deleted.invalid`, password: `${crypto.randomUUID()}${crypto.randomUUID()}`, email_confirm: true, user_metadata: {}, ban_duration: '876000h',
  });
  if (locked.error) {
    console.error('Sign-in could not be closed during deletion:', locked.error.message);
    throw new Error('The sign-in could not be closed, so nothing was deleted. Try again in a few minutes.');
  }
  const { data: intakeFiles, error: intakeError } = await db.from('client_intakes').select('pdf_path').eq('user_id', request.user_id);
  if (intakeError) throw intakeError;
  if (intakeFiles?.length) {
    const cleared = await db.storage.from('client-intakes').remove(intakeFiles.map(intake => intake.pdf_path));
    if (cleared.error) throw new Error('Private intake files could not be removed. Retry completing the request.');
  }
  const removed = await db.rpc('anonymize_member_internal', { _user_id: request.user_id, _actor: actorId, _request_id: requestId });
  if (removed.error) throw removed.error;
  return { completed: true, bookingsCancelled: Number((removed.data as { bookings_cancelled?: number } | null)?.bookings_cancelled) || 0 };
}

endpoint(async req => {
  const user = await authenticatedUser(req);
  const input = schema.parse(await req.json());
  const db = database();

  if (input.action === 'request_deletion') {
    const { data, error } = await db.rpc('request_account_deletion_internal', { _user_id: user.id, _reason: input.reason ?? null });
    if (error) throw error;
    const { data: who } = await db.from('profiles').select('first_name,last_name,email').eq('id', user.id).maybeSingle();
    const name = `${who?.first_name ?? ''} ${who?.last_name ?? ''}`.trim() || who?.email || 'A member';
    await sendOpsAlert(db, `account-deletion:${data}`, `Account deletion request from ${name}`,
      `<p><strong>${escapeHtml(name)}</strong> (${escapeHtml(who?.email ?? '')}) asked for their account to be deleted.</p><p><strong>Reason:</strong> ${escapeHtml(input.reason || 'Not given')}</p><p>Complete or decline it within 30 days in Admin → Membership Settings → Requests. Completing it cancels their membership and upcoming classes and removes their personal details; payment records and their signed waiver are kept.</p>`,
      { throttle: false, audience: 'member_request' });
    deliverQueuedMessages();
    return json({ requested: true, id: data });
  }

  await requireAdmin(db, user.id);
  if (input.action === 'decline_deletion') {
    const { error } = await db.rpc('decline_account_deletion_internal', { _request_id: input.requestId, _actor: user.id, _note: input.note });
    if (error) throw error;
    deliverQueuedMessages();
    return json({ declined: true });
  }
  if (input.action === 'admin_delete') {
    if (input.userId === user.id) throw new Error('You cannot delete the account you are signed in with.');
    // Reuse a request the member already made; otherwise record one on their behalf with the studio's reason.
    const { data: open, error: openError } = await db.from('account_requests').select('id').eq('user_id', input.userId).eq('kind', 'deletion').eq('status', 'requested').maybeSingle();
    if (openError) throw openError;
    let requestId = open?.id as string | undefined;
    if (!requestId) {
      const created = await db.rpc('request_account_deletion_internal', { _user_id: input.userId, _reason: `Started by the studio: ${input.reason}`.slice(0, 500), _actor: user.id });
      if (created.error) throw created.error;
      requestId = created.data as string;
    }
    return json(await completeDeletion(db, user.id, requestId));
  }
  return json(await completeDeletion(db, user.id, input.requestId));
});
