import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const DRIVE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.file',
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of DRIVE_SCOPES) {
  provider.addScope(scope);
}

let isSigningIn = false;
// Access token is cached in memory only (never localStorage or sessionStorage).
let cachedAccessToken: string | null = null;

export function initAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void,
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive access token was not returned.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export async function logout(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
}

export async function listDriveFiles(
  accessToken: string,
  query?: string,
): Promise<DriveFileItem[]> {
  const filters = ['trashed = false'];
  if (query && query.trim()) {
    const safe = query.trim().replace(/'/g, "\\'");
    filters.push(`name contains '${safe}'`);
  }
  const params = new URLSearchParams({
    q: filters.join(' and '),
    pageSize: '20',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,size,webViewLink)',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive list failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function downloadDriveFileTextOrBase64(
  accessToken: string,
  file: DriveFileItem,
): Promise<{ text?: string; base64?: string; mimeType: string }> {
  // Google Docs native format -> export as plain text
  if (file.mimeType === 'application/vnd.google-apps.document') {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (res.status === 401) {
      cachedAccessToken = null;
      throw new Error('DRIVE_UNAUTHORIZED');
    }
    if (!res.ok) throw new Error(`Failed to export Google Doc (${res.status})`);
    return { text: await res.text(), mimeType: 'text/plain' };
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) throw new Error(`Failed to download file (${res.status})`);

  if (file.mimeType.startsWith('text/') || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
    return { text: await res.text(), mimeType: 'text/plain' };
  }

  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return { base64: btoa(binary), mimeType: file.mimeType };
}

export async function uploadBlobToDrive(
  accessToken: string,
  filename: string,
  blob: Blob,
): Promise<DriveFileItem> {
  const metadata = {
    name: filename,
    mimeType: blob.type || 'application/octet-stream',
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' }),
  );
  form.append('file', blob, filename);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,modifiedTime,webViewLink',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    },
  );
  if (res.status === 401) {
    cachedAccessToken = null;
    throw new Error('DRIVE_UNAUTHORIZED');
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Drive upload failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as DriveFileItem;
}
