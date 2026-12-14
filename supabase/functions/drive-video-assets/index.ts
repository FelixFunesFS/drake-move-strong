import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';

const ROOT_FOLDER_ID = '1uD-lkEASqO9FGcmOMncP8ZirU_J0-xXF';
const GATEWAY = 'https://connector-gateway.lovable.dev/google_drive/drive/v3';
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const requestSchema = z.object({
  action: z.enum(['list', 'media']),
  id: z.string().regex(/^[A-Za-z0-9_-]{10,200}$/).optional(),
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

class ProviderError extends Error {
  status: number;
  details: string;
  constructor(status: number, details: string) { super('Google Drive request failed'); this.status = status; this.details = details; }
}

async function driveFetch(path: string) {
  const apiKey = Deno.env.get('LOVABLE_API_KEY');
  const connectionKey = Deno.env.get('GOOGLE_DRIVE_API_KEY');
  if (!apiKey || !connectionKey) throw new Error('The Google Drive connection is not configured.');
  const response = await fetch(`${GATEWAY}${path}`, { headers: { Authorization: `Bearer ${apiKey}`, 'X-Connection-Api-Key': connectionKey } });
  if (!response.ok) {
    const details = await response.text();
    console.error(`Drive gateway failed [${response.status}]: ${details.slice(0, 1200)}`);
    throw new ProviderError(response.status, details.slice(0, 4000));
  }
  return response;
}

interface DriveFile {
  id: string; name: string; mimeType: string; size?: string; modifiedTime?: string; thumbnailLink?: string;
  parents?: string[]; videoMediaMetadata?: { width?: number; height?: number; durationMillis?: string };
}

async function folderContents(folderId: string): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  let pageToken = '';
  for (let page = 0; page < 4; page += 1) {
    const query = new URLSearchParams({
      q: `'${folderId}' in parents and trashed = false`, pageSize: '100', orderBy: 'modifiedTime desc',
      fields: 'nextPageToken,files(id,name,mimeType,size,modifiedTime,thumbnailLink,parents,videoMediaMetadata)',
    });
    if (pageToken) query.set('pageToken', pageToken);
    const response = await driveFetch(`/files?${query}`);
    const data = await response.json() as { files?: DriveFile[]; nextPageToken?: string };
    files.push(...(data.files ?? []));
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }
  return files;
}

async function listFootage() {
  const queue: Array<{ id: string; path: string; depth: number }> = [{ id: ROOT_FOLDER_ID, path: 'Footage', depth: 0 }];
  const videos: Array<Record<string, unknown>> = [];
  let visited = 0;
  while (queue.length && visited < 40 && videos.length < 100) {
    const folder = queue.shift()!;
    visited += 1;
    const contents = await folderContents(folder.id);
    for (const file of contents) {
      if (file.mimeType === 'application/vnd.google-apps.folder' && folder.depth < 5) {
        queue.push({ id: file.id, path: `${folder.path} / ${file.name}`, depth: folder.depth + 1 });
      } else if (file.mimeType.startsWith('video/')) {
        videos.push({
          id: file.id, name: file.name, mimeType: file.mimeType, size: Number(file.size || 0), modifiedTime: file.modifiedTime,
          thumbnailLink: file.thumbnailLink, durationMs: Number(file.videoMediaMetadata?.durationMillis || 0),
          width: file.videoMediaMetadata?.width || 0, height: file.videoMediaMetadata?.height || 0, folderPath: folder.path,
        });
      }
    }
  }
  videos.sort((a, b) => String(b.modifiedTime || '').localeCompare(String(a.modifiedTime || '')));
  return videos;
}

async function verifiedVideo(id: string): Promise<DriveFile> {
  const fields = 'id,name,mimeType,size,parents,videoMediaMetadata';
  const response = await driveFetch(`/files/${encodeURIComponent(id)}?fields=${encodeURIComponent(fields)}`);
  const file = await response.json() as DriveFile;
  if (!file.mimeType.startsWith('video/')) throw new ProviderError(400, 'The selected Drive file is not a video.');
  if (Number(file.size || 0) > MAX_VIDEO_BYTES) throw new ProviderError(413, 'This video is over 200 MB. Choose a shorter clip or upload a compressed copy from your device.');
  let parents = file.parents ?? [];
  for (let depth = 0; depth < 7; depth += 1) {
    if (parents.includes(ROOT_FOLDER_ID)) return file;
    if (!parents.length || depth === 6) break;
    const parentResponse = await driveFetch(`/files/${encodeURIComponent(parents[0])}?fields=id,parents`);
    const parent = await parentResponse.json() as { parents?: string[] };
    parents = parent.parents ?? [];
  }
  throw new ProviderError(403, 'This video is outside the Drake Fitness footage folder.');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    const auth = req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in as the owner to use the footage library.' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } });
    const { data: identity, error: identityError } = await client.auth.getUser();
    if (identityError || !identity.user) return json({ error: 'Your session expired. Sign in again.' }, 401);
    const { data: admin, error: roleError } = await client.rpc('has_role', { _user_id: identity.user.id, _role: 'admin' });
    if (roleError || !admin) return json({ error: 'Only the owner can open the Drake Fitness footage library.' }, 403);
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success || (parsed.data.action === 'media' && !parsed.data.id)) return json({ error: 'Choose a valid Drive video and try again.' }, 400);
    if (parsed.data.action === 'list') return json({ files: await listFootage(), rootFolder: 'Drake Fitness footage' });

    const file = await verifiedVideo(parsed.data.id!);
    const upstream = await driveFetch(`/files/${encodeURIComponent(file.id)}?alt=media`);
    const headers = new Headers(corsHeaders);
    // The Supabase browser client only preserves binary bodies as Blob for octet-stream.
    headers.set('Content-Type', 'application/octet-stream');
    headers.set('Cache-Control', 'private, no-store');
    headers.set('X-Content-Type-Options', 'nosniff');
    if (file.size) headers.set('Content-Length', file.size);
    return new Response(upstream.body, { status: 200, headers });
  } catch (error) {
    if (error instanceof ProviderError) return json({ error: 'Google Drive could not provide this video.', status: error.status, details: error.details }, error.status);
    console.error('drive-video-assets failed', error instanceof Error ? error.message : 'Unknown error');
    return json({ error: error instanceof Error ? error.message : 'The footage library could not be loaded.' }, 500);
  }
});
