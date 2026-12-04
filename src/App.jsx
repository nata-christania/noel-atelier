import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
} from 'react';
import * as THREE from 'three';
import {
  Heart,
  TreePine,
  Crown,
  Lightbulb,
  Gift,
  Home,
  Trees,
  Mail,
  Lock,
  Unlock,
  Share2,
  Check,
  SlidersHorizontal,
  X,
  Plus,
  Trash2,
  Wand2,
  Calendar,
  Send,
  User,
  Star,
  Music,
  Play,
  Square,
  Search,
  UserPlus,
  Disc3,
  Clock,
  Link2,
  ExternalLink,
  ImagePlus,
  Camera,
  KeyRound,
  ShieldCheck,
  LogOut,
  AlertTriangle,
} from 'lucide-react';

const CLOUD_CONFIG = {
  supabaseUrl:
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
    'https://ehpgrqxlgrezttsnzplp.supabase.co',
  supabaseAnonKey:
    (typeof import.meta !== 'undefined' &&
      import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVocGdycXhsZ3JlenR0c256cGxwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzNzUwNzEsImV4cCI6MjExMTk1MTA3MX0.wTR-SQWKSsvv4tWtKcOq5gaoUTSprO-DXKHHSoHFw00',
};

const IS_CLOUD_ENABLED = Boolean(
  CLOUD_CONFIG.supabaseUrl && CLOUD_CONFIG.supabaseAnonKey
);

// ============================================================================
// DEVELOPER CONFIGURATION: EDIT ALL WEBSITE TEXT HERE
// ============================================================================

const SITE_TEXTS = {
  brandTitle: 'Noël Atelier',
  createTreeButton: 'Create Your Tree',
  ownerModeLabel: 'Owner Login',
  visitorModeLabel: 'Visitor',
  writeLetterButton: 'Write a Letter',
  envelopesButton: 'Envelopes',

  defaultTreeHeadline: '',
  fallbackTreeHeadline: 'My Christmas Tree',
  visitorBanner: 'Decorate a branch & seal a wish for Christmas!',

  studioTitle: 'Tree & Hearth Studio',

  accountModalCreateTitle: 'Claim Your Christmas Tree',
  accountModalEditTitle: 'Owner Tree Settings & PIN',
  accountModalSubtitle:
    'Set your display name & secret owner PIN so only you can edit settings or open envelopes on Christmas',
  accountNamePlaceholder: 'Enter your name (e.g., Emmanuel)',
  accountPinPlaceholder: 'Create a 6–32 character Owner PIN',
  accountCreateSubmit: 'Create & Lock My Tree',
  accountSaveSubmit: 'Save Owner Profile',

  ownerLoginTitle: 'Tree Owner Verification',
  ownerLoginSubtitle:
    'Enter your Owner PIN to customize this tree or check your sealed envelopes',
  ownerLoginSubmit: 'Unlock Owner Controls',

  composerTitle: 'Seal a Christmas Message',
  composerSubtitle:
    'Your name, photos, song clip & note are locked on the server until December 25',
  composerNamePlaceholder: 'e.g., Secret Santa',
  composerSongPlaceholder: 'Search songs, or paste a YouTube / Spotify link...',
  composerMessagePlaceholder: 'Write a warm message to be opened on Christmas...',
  composerSubmitButton: 'Seal & Hang on Tree',

  galleryEmptyText:
    'No envelopes on your tree yet. Share your tree with friends!',
  lockedTitle: 'Server-Locked Until Christmas',
  lockedDescription:
    'No peeking! The sender’s name, photos, attached song, and message are withheld by the server until December 25.',
  lockedDismissButton: 'I’ll Wait Until Christmas',
  unlockedBadge: 'Christmas Note',
  unlockedFromLabel: 'With warm wishes from',

  interactionHint:
    'Drag to rotate 360° • Scroll or pinch to zoom • Tap tree to hang ornaments',
};

// ============================================================================
// 1. CRYPTO PIN HASHING & CLOUD STORAGE SERVICE
// ============================================================================

const MIN_OWNER_PIN_LENGTH = 6;
const MAX_OWNER_PIN_LENGTH = 32;

const STORAGE_KEYS = {
  TREE_CONFIG: 'christmas_tree_v7_config',
  ORNAMENTS: 'christmas_tree_v7_ornaments',
  MESSAGES: 'christmas_tree_v7_messages',
  OWNER_PROFILE: 'christmas_tree_v7_owner',
  OWNER_TOKEN: 'christmas_tree_v7_owner_token',
  ACTIVE_TREE_ID: 'christmas_tree_v7_tree_id',
};

const DEFAULT_TREE_CONFIG = {
  treeStyle: 'fraser',
  topperStyle: 'star',
  lightColor: 'yellow',
  lightMode: 'twinkle',
  lightsEnabled: true,
  giftLayout: 'crescent',
  environmentMode: 'indoor',
};

function generateTreeSlug(name = 'tree') {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 18);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${clean || 'noel'}-${rand}`;
}

function getOrCreateLocalTreeId() {
  try {
    const params = new URLSearchParams(window.location.search);
    const urlTreeId = params.get('tree');
    if (urlTreeId) return urlTreeId;

    let savedId = localStorage.getItem(STORAGE_KEYS.ACTIVE_TREE_ID);
    if (!savedId) {
      savedId = generateTreeSlug('my-tree');
      localStorage.setItem(STORAGE_KEYS.ACTIVE_TREE_ID, savedId);
    }
    return savedId;
  } catch {
    return 'default-tree';
  }
}

async function hashOwnerPin(treeId, rawPin) {
  const normalized = `${treeId}::${String(rawPin || '').trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(normalized);
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

function getClientTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function lsGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function lsSet(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

// Every cloud call goes through a server-side function (RPC). The browser never
// reads or writes the tables directly, so the public anon key is harmless.
// Server errors such as NOT_OWNER or LOCKED_UNTIL_DEC_25 arrive as err.message.
async function supabaseRpc(fnName, params = {}) {
  const baseUrl = CLOUD_CONFIG.supabaseUrl.replace(/\/$/, '');
  const res = await fetch(`${baseUrl}/rest/v1/rpc/${fnName}`, {
    method: 'POST',
    headers: {
      apikey: CLOUD_CONFIG.supabaseAnonKey,
      Authorization: `Bearer ${CLOUD_CONFIG.supabaseAnonKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  });
  const text = await res.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) {
    const serverMessage =
      (body && typeof body === 'object' && body.message) ||
      (typeof body === 'string' && body) ||
      `Cloud request failed (${res.status})`;
    const err = new Error(serverMessage);
    err.status = res.status;
    err.code = body && typeof body === 'object' ? body.code : undefined;
    throw err;
  }
  return body;
}

const mapMessageRow = (row) => ({
  id: row.id,
  senderName: row.sender_name,
  content: row.content,
  envelopeStyle: row.envelope_style || 'crimson',
  song: row.song || null,
  photos: Array.isArray(row.photos) ? row.photos : [],
  createdAt: row.created_at,
});

const mapEnvelopeStub = (row) => ({
  id: row.id,
  envelopeStyle: row.envelope_style || row.envelopeStyle || 'crimson',
  createdAt: row.created_at || row.createdAt,
  isLockedShell: true,
});

function describeStorageError(err, fallback) {
  const known = {
    TREE_ALREADY_CLAIMED:
      'Someone already claimed this tree. Reload the page to create your own.',
    TREE_NOT_CLAIMED:
      'This tree has not been claimed by its owner yet, so it cannot receive letters.',
    INVALID_PIN: `The Owner PIN must be ${MIN_OWNER_PIN_LENGTH}–${MAX_OWNER_PIN_LENGTH} characters.`,
    INVALID_NAME: 'Please enter a valid name (1–32 characters).',
    TOO_MANY_ORNAMENTS: 'This tree already has the maximum number of ornaments.',
    TOO_MANY_MESSAGES: 'This tree has reached its maximum number of letters.',
    TOO_MANY_PHOTOS: `You can attach up to ${MAX_PHOTOS_PER_LETTER} photos per letter.`,
    INVALID_PHOTO: 'One of the photos could not be accepted. Try a smaller image.',
    INVALID_MESSAGE: 'Please check the name and message, then try again.',
  };
  return known[String(err?.message || '')] || fallback;
}

function compressImageFile(file, maxDimension = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve({
          id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name || 'Christmas Photo',
          dataUrl,
        });
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function isServerDec25Unlocked(serverNow = new Date()) {
  const year = serverNow.getFullYear();
  const dec25 = new Date(year, 11, 25, 0, 0, 0);
  return serverNow >= dec25;
}

// Local/offline mode (no Supabase configured) keeps everything in localStorage.
// That mode is for testing only: nothing is truly locked there.
function localOwnerProfile(treeId) {
  return safeJsonParse(lsGet(`${STORAGE_KEYS.OWNER_PROFILE}_${treeId}`), null);
}

function localAssertOwner(treeId, token) {
  const profile = localOwnerProfile(treeId);
  if (!profile || !token || profile.pinHash !== token) {
    throw new Error('NOT_OWNER');
  }
}

const storageService = {
  getSavedOwnerToken(treeId) {
    return lsGet(`${STORAGE_KEYS.OWNER_TOKEN}_${treeId}`) || '';
  },

  saveOwnerToken(treeId, token) {
    try {
      if (token) {
        localStorage.setItem(`${STORAGE_KEYS.OWNER_TOKEN}_${treeId}`, token);
      } else {
        localStorage.removeItem(`${STORAGE_KEYS.OWNER_TOKEN}_${treeId}`);
      }
    } catch {
      // ignore storage errors
    }
  },

  async loadPublicTreeState(treeId) {
    if (IS_CLOUD_ENABLED && treeId) {
      const data = (await supabaseRpc('get_public_tree', { p_tree_id: treeId })) || {};
      const claimed = Boolean(data.exists);
      return {
        existsInCloud: claimed,
        ownerProfile:
          claimed && data.owner_name
            ? { id: treeId, name: data.owner_name, hasPin: true }
            : null,
        config: { ...DEFAULT_TREE_CONFIG, ...(data.config || {}) },
        ornaments: Array.isArray(data.ornaments)
          ? data.ornaments.map((o) => ({
              id: o.id,
              type: o.type,
              position: o.position,
              normal: o.normal,
              scale: Number(o.scale) || 1,
            }))
          : generateDefaultOrnaments('fraser'),
        envelopes: (data.envelopes || []).map(mapEnvelopeStub),
      };
    }

    const suffix = `_${treeId}`;
    const storedOwner = localOwnerProfile(treeId);
    const config = {
      ...DEFAULT_TREE_CONFIG,
      ...safeJsonParse(lsGet(STORAGE_KEYS.TREE_CONFIG + suffix), {}),
    };
    const storedOrnaments = safeJsonParse(lsGet(STORAGE_KEYS.ORNAMENTS + suffix), null);
    const messages = safeJsonParse(lsGet(STORAGE_KEYS.MESSAGES + suffix), []);

    return {
      existsInCloud: Boolean(storedOwner),
      ownerProfile: storedOwner
        ? { id: treeId, name: storedOwner.name, hasPin: true }
        : null,
      config,
      ornaments: Array.isArray(storedOrnaments)
        ? storedOrnaments
        : generateDefaultOrnaments(config.treeStyle),
      envelopes: (Array.isArray(messages) ? messages : []).map(mapEnvelopeStub),
    };
  },

  // Cloud: the PIN is checked on the server (bcrypt) and a random session token
  // comes back. Local mode: token is the locally hashed PIN.
  async verifyOwnerPin(treeId, rawPin) {
    const pin = String(rawPin || '').trim();
    if (IS_CLOUD_ENABLED && treeId) {
      const res = await supabaseRpc('verify_owner_pin', {
        p_tree_id: treeId,
        p_pin: pin,
        p_timezone: getClientTimeZone(),
      });
      if (res?.ok && res.token) {
        this.saveOwnerToken(treeId, res.token);
        return {
          ok: true,
          token: res.token,
          ownerProfile: { id: treeId, name: res.owner_name, hasPin: true },
        };
      }
      return {
        ok: false,
        reason: res?.reason || 'invalid_pin',
        retryAfterSec: res?.retry_after_sec || 0,
      };
    }

    const profile = localOwnerProfile(treeId);
    if (!profile) return { ok: false, reason: 'no_owner' };
    const pinHash = await hashOwnerPin(treeId, pin);
    if (profile.pinHash === pinHash) {
      this.saveOwnerToken(treeId, pinHash);
      return {
        ok: true,
        token: pinHash,
        ownerProfile: { id: treeId, name: profile.name, hasPin: true },
      };
    }
    return { ok: false, reason: 'invalid_pin' };
  },

  async validateStoredSession(treeId) {
    const token = this.getSavedOwnerToken(treeId);
    if (!token) return false;
    if (IS_CLOUD_ENABLED && treeId) {
      try {
        const valid = Boolean(
          await supabaseRpc('check_owner_session', {
            p_tree_id: treeId,
            p_token: token,
          })
        );
        if (!valid) this.saveOwnerToken(treeId, '');
        return valid;
      } catch {
        // network problem: keep the token, just don't treat the user as owner now
        return false;
      }
    }
    const profile = localOwnerProfile(treeId);
    return Boolean(profile && profile.pinHash === token);
  },

  async logoutOwner(treeId, token) {
    if (IS_CLOUD_ENABLED && treeId && token) {
      try {
        await supabaseRpc('owner_logout', { p_tree_id: treeId, p_token: token });
      } catch {
        // best effort: the local token is removed by the caller anyway
      }
    }
  },

  async fetchUnlockedMessagesForOwner(treeId, token) {
    if (!token) {
      throw new Error('NOT_OWNER');
    }
    if (IS_CLOUD_ENABLED && treeId) {
      const rows = await supabaseRpc('get_unlocked_tree_messages', {
        p_tree_id: treeId,
        p_token: token,
      });
      return (Array.isArray(rows) ? rows : []).map(mapMessageRow);
    }

    localAssertOwner(treeId, token);
    if (!isServerDec25Unlocked(new Date())) {
      throw new Error('LOCKED_UNTIL_DEC_25');
    }
    const stored = safeJsonParse(lsGet(`${STORAGE_KEYS.MESSAGES}_${treeId}`), []);
    return Array.isArray(stored) ? stored : [];
  },

  // Atomic on the server: fails with TREE_ALREADY_CLAIMED if someone owns it.
  async claimTree(treeId, { ownerName, pin, config, ornaments }) {
    if (IS_CLOUD_ENABLED && treeId) {
      const res = await supabaseRpc('claim_tree', {
        p_tree_id: treeId,
        p_owner_name: ownerName,
        p_pin: pin,
        p_config: config || null,
        p_ornaments: Array.isArray(ornaments) ? ornaments : null,
        p_timezone: getClientTimeZone(),
      });
      if (!res?.token) throw new Error('Claim failed');
      this.saveOwnerToken(treeId, res.token);
      return {
        token: res.token,
        ownerProfile: { id: treeId, name: ownerName, hasPin: true },
      };
    }

    if (localOwnerProfile(treeId)) throw new Error('TREE_ALREADY_CLAIMED');
    const pinHash = await hashOwnerPin(treeId, pin);
    const suffix = `_${treeId}`;
    lsSet(
      STORAGE_KEYS.OWNER_PROFILE + suffix,
      JSON.stringify({ id: treeId, name: ownerName, pinHash, hasPin: true })
    );
    if (config) lsSet(STORAGE_KEYS.TREE_CONFIG + suffix, JSON.stringify(config));
    if (Array.isArray(ornaments)) {
      lsSet(STORAGE_KEYS.ORNAMENTS + suffix, JSON.stringify(ornaments));
    }
    this.saveOwnerToken(treeId, pinHash);
    return {
      token: pinHash,
      ownerProfile: { id: treeId, name: ownerName, hasPin: true },
    };
  },

  // Changing the PIN signs out other devices and returns a fresh token.
  async updateOwnerProfile(treeId, token, { ownerName, newPin }) {
    if (IS_CLOUD_ENABLED && treeId) {
      const res = await supabaseRpc('update_owner_settings', {
        p_tree_id: treeId,
        p_token: token,
        p_owner_name: ownerName ?? null,
        p_new_pin: newPin || null,
      });
      if (res?.token) this.saveOwnerToken(treeId, res.token);
      return { token: res?.token || null };
    }

    localAssertOwner(treeId, token);
    const profile = localOwnerProfile(treeId);
    const next = { ...profile };
    if (ownerName) next.name = ownerName;
    if (newPin) next.pinHash = await hashOwnerPin(treeId, newPin);
    lsSet(`${STORAGE_KEYS.OWNER_PROFILE}_${treeId}`, JSON.stringify(next));
    if (newPin) this.saveOwnerToken(treeId, next.pinHash);
    return { token: newPin ? next.pinHash : null };
  },

  async saveTreeConfig(treeId, token, config) {
    if (IS_CLOUD_ENABLED && treeId) {
      await supabaseRpc('save_tree_config', {
        p_tree_id: treeId,
        p_token: token,
        p_config: config,
      });
      return;
    }
    localAssertOwner(treeId, token);
    lsSet(`${STORAGE_KEYS.TREE_CONFIG}_${treeId}`, JSON.stringify(config));
  },

  // Anyone (visitors included) may hang an ornament.
  async addOrnament(treeId, ornament, updatedSnapshot) {
    if (IS_CLOUD_ENABLED && treeId) {
      await supabaseRpc('add_ornament', {
        p_tree_id: treeId,
        p_id: ornament.id,
        p_type: ornament.type,
        p_position: ornament.position,
        p_normal: ornament.normal,
        p_scale: ornament.scale || 1,
      });
      return;
    }
    lsSet(`${STORAGE_KEYS.ORNAMENTS}_${treeId}`, JSON.stringify(updatedSnapshot));
  },

  async removeOrnament(treeId, token, ornamentId, remainingSnapshot) {
    if (IS_CLOUD_ENABLED && treeId) {
      await supabaseRpc('remove_ornament', {
        p_tree_id: treeId,
        p_token: token,
        p_id: ornamentId,
      });
      return;
    }
    localAssertOwner(treeId, token);
    lsSet(`${STORAGE_KEYS.ORNAMENTS}_${treeId}`, JSON.stringify(remainingSnapshot));
  },

  async replaceOrnaments(treeId, token, nextOrnaments) {
    if (IS_CLOUD_ENABLED && treeId) {
      await supabaseRpc('replace_ornaments', {
        p_tree_id: treeId,
        p_token: token,
        p_ornaments: nextOrnaments,
      });
      return;
    }
    localAssertOwner(treeId, token);
    lsSet(`${STORAGE_KEYS.ORNAMENTS}_${treeId}`, JSON.stringify(nextOrnaments));
  },

  async addMessage(treeId, { senderName, content, envelopeStyle, song, photos }) {
    const newMsg = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      senderName: senderName.trim(),
      content: content.trim(),
      song: song || null,
      photos: Array.isArray(photos) ? photos : [],
      envelopeStyle,
      createdAt: new Date().toISOString(),
    };

    if (IS_CLOUD_ENABLED && treeId) {
      const res = await supabaseRpc('add_message', {
        p_tree_id: treeId,
        p_id: newMsg.id,
        p_sender_name: newMsg.senderName,
        p_content: newMsg.content,
        p_envelope_style: newMsg.envelopeStyle,
        p_song: newMsg.song,
        p_photos: newMsg.photos,
      });
      return mapEnvelopeStub({
        id: res?.id || newMsg.id,
        envelope_style: res?.envelope_style || newMsg.envelopeStyle,
        created_at: res?.created_at || newMsg.createdAt,
      });
    }

    const key = `${STORAGE_KEYS.MESSAGES}_${treeId}`;
    const current = safeJsonParse(lsGet(key), []);
    const updated = [newMsg, ...(Array.isArray(current) ? current : [])];
    if (!lsSet(key, JSON.stringify(updated))) {
      throw new Error('LOCAL_STORAGE_FULL');
    }
    return mapEnvelopeStub(newMsg);
  },
};

// ============================================================================
// 2. SONG PREVIEWS, YOUTUBE CLIPS & SPOTIFY FALLBACK PLAYER
// ============================================================================
//
// What can really be cut:
//  - Song list & song search: Apple's short preview file (about 30s), played in
//    a normal <audio> tag. The clip is cut inside that preview.
//  - Pasted YouTube link: official YouTube player. Any part of the full video.
//  - Pasted Spotify link: Spotify's own embed. Spotify decides which part plays,
//    so no cut tool is offered.

const MAX_CLIP_SECONDS = 30;
const MIN_CLIP_SECONDS = 5;
const DEFAULT_PREVIEW_CLIP_SECONDS = 15;
const ASSUMED_PREVIEW_SECONDS = 30;
const MAX_PHOTOS_PER_LETTER = 4;
const SPOTIFY_PLACEHOLDER_TITLE = 'Spotify Track';
const YOUTUBE_PLACEHOLDER_TITLE = 'YouTube Song';
const UNKNOWN_ARTIST = 'Dedicated Track';

function formatSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

// Accepts "95", "95s" or "1m35s" (the ?t= value on YouTube links)
function parseTimestampParam(value) {
  if (!value) return 0;
  if (/^\d+s?$/.test(value)) return parseInt(value, 10);
  const m = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!m) return 0;
  return Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0);
}

function parseSongUrl(rawUrl) {
  const input = (rawUrl || '').trim();
  if (!input) return null;

  const spMatch = input.match(
    /(?:open\.spotify\.com\/(?:intl-[a-z]+\/)?track\/|spotify:track:)([a-zA-Z0-9]{22})/
  );
  if (spMatch) {
    return {
      id: `sp-${spMatch[1]}`,
      provider: 'spotify',
      spotifyTrackId: spMatch[1],
      sourceUrl: input,
      title: SPOTIFY_PLACEHOLDER_TITLE,
      artist: 'Official Spotify Embed',
      genre: 'Spotify',
      durationSec: 0,
      defaultStartSec: 0,
    };
  }

  const ytMatch = input.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/))([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch) {
    const timeMatch = input.match(/[?&](?:t|start)=([0-9hms]+)/);
    return {
      id: `yt-${ytMatch[1]}`,
      provider: 'youtube',
      youtubeId: ytMatch[1],
      sourceUrl: input,
      title: YOUTUBE_PLACEHOLDER_TITLE,
      artist: 'YouTube',
      genre: 'YouTube',
      durationSec: 0,
      defaultStartSec: parseTimestampParam(timeMatch?.[1]),
    };
  }

  return null;
}

const CURATED_SONGS = [
  { id: 'song-best-part', provider: 'spotify', spotifyTrackId: '1RMJOxR6GRPsBHL8qeC2ux', title: 'Best Part (feat. H.E.R.)', artist: 'Daniel Caesar', genre: 'R&B', durationSec: 209, defaultStartSec: 54 },
  { id: 'song-die-with-a-smile', provider: 'spotify', spotifyTrackId: '2plbrEY59IikOBgBGLjaoe', title: 'Die With A Smile', artist: 'Lady Gaga & Bruno Mars', genre: 'Pop', durationSec: 251, defaultStartSec: 72 },
  { id: 'song-birds-of-a-feather', provider: 'spotify', spotifyTrackId: '6dOtVTDdiauQNBQEDOtlAB', title: 'BIRDS OF A FEATHER', artist: 'Billie Eilish', genre: 'Pop', durationSec: 210, defaultStartSec: 55 },
  { id: 'song-lover', provider: 'spotify', spotifyTrackId: '1dGr1c8CrMLDpV6mPbImSI', title: 'Lover', artist: 'Taylor Swift', genre: 'Pop', durationSec: 221, defaultStartSec: 64 },
  { id: 'song-yellow', provider: 'spotify', spotifyTrackId: '3AJwUDP919kvQ9QcozQPxg', title: 'Yellow', artist: 'Coldplay', genre: 'Alternative', durationSec: 266, defaultStartSec: 84 },
  { id: 'song-until-i-found-you', provider: 'spotify', spotifyTrackId: '0T5iIrXA4p5GsubkhuBIKV', title: 'Until I Found You', artist: 'Stephen Sanchez', genre: 'Indie', durationSec: 177, defaultStartSec: 46 },
  { id: 'song-from-the-start', provider: 'spotify', spotifyTrackId: '4rXLjWdF2ZZpXCVTfWcshS', title: 'From The Start', artist: 'Laufey', genre: 'Jazz', durationSec: 169, defaultStartSec: 38 },
  { id: 'song-seasons', provider: 'spotify', spotifyTrackId: '5Vb57lR024A8v21c4s6L8v', title: 'seasons', artist: 'wave to earth', genre: 'Indie', durationSec: 256, defaultStartSec: 70 },
  { id: 'song-snooze', provider: 'spotify', spotifyTrackId: '4iZ4pt7kvcaH6Yo8UoZ4s2', title: 'Snooze', artist: 'SZA', genre: 'R&B', durationSec: 201, defaultStartSec: 51 },
  { id: 'song-snowman', provider: 'spotify', spotifyTrackId: '7uoFMmxln0GPXQ0AcCBXRq', title: 'Snowman', artist: 'Sia', genre: 'Christmas', durationSec: 165, defaultStartSec: 48 },
  { id: 'song-its-beginning', provider: 'spotify', spotifyTrackId: '0lLdorYw7lVrJydTINhWdI', title: "It's Beginning to Look a Lot Like Christmas", artist: 'Michael Bublé', genre: 'Christmas', durationSec: 206, defaultStartSec: 44 },
];

function mapItunesTrack(item) {
  return {
    id: `itunes-${item.trackId}`,
    provider: 'itunes',
    title: item.trackName,
    artist: item.artistName,
    genre: item.primaryGenreName || 'Music',
    durationSec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 0,
    previewUrl: item.previewUrl || '',
    artworkUrl: item.artworkUrl60 || '',
  };
}

async function searchItunes(term, limit = 10) {
  const res = await fetch(
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}`
  );
  if (!res.ok) throw new Error('Search unavailable');
  const data = await res.json();
  return data.results || [];
}

function normalizeForMatch(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\p{M}]/gu, '');
}

const previewLookupCache = new Map();

// Finds a playable preview for a song we only know by title & artist
// (the curated list, custom titles, and letters saved before previews existed).
function findPreviewForSong(title, artist) {
  const knownArtist = artist && artist !== UNKNOWN_ARTIST ? artist : '';
  const cacheKey = `${title}::${knownArtist}`;
  if (!previewLookupCache.has(cacheKey)) {
    const term = `${title.replace(/\(.*?\)/g, '')} ${knownArtist}`.trim();
    const request = searchItunes(term, 10)
      .then((results) => {
        const wantTitle = normalizeForMatch(title);
        const wantArtists = knownArtist.split(/&|,/).map(normalizeForMatch).filter(Boolean);
        const candidates = results.filter(
          (r) =>
            r.previewUrl &&
            (wantArtists.length === 0 ||
              wantArtists.some((a) => normalizeForMatch(r.artistName).includes(a)))
        );
        const hit =
          candidates.find((r) => normalizeForMatch(r.trackName) === wantTitle) ||
          (wantArtists.length > 0 &&
            candidates.find((r) => normalizeForMatch(r.trackName).startsWith(wantTitle)));
        return hit && wantTitle ? mapItunesTrack(hit) : null;
      })
      .catch((err) => {
        previewLookupCache.delete(cacheKey);
        throw err;
      });
    previewLookupCache.set(cacheKey, request);
  }
  return previewLookupCache.get(cacheKey);
}

function useSongPreview(song, deadUrl) {
  const savedUrl = song?.previewUrl && song.previewUrl !== deadUrl ? song.previewUrl : '';
  const needsLookup = Boolean(
    song &&
      song.provider !== 'youtube' &&
      !savedUrl &&
      song.title &&
      song.title !== SPOTIFY_PLACEHOLDER_TITLE
  );
  const lookupKey = needsLookup ? `${song.title}::${song.artist}::${deadUrl}` : '';
  const [lookup, setLookup] = useState({ key: '', status: 'loading', url: '' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!lookupKey) return;
    let cancelled = false;
    findPreviewForSong(song.title, song.artist)
      .then((match) => {
        if (cancelled) return;
        setLookup({ key: lookupKey, status: match ? 'ready' : 'missing', url: match?.previewUrl || '' });
      })
      .catch(() => {
        if (!cancelled) setLookup({ key: lookupKey, status: 'error', url: '' });
      });
    return () => {
      cancelled = true;
    };
  }, [lookupKey, attempt]);

  const retry = () => {
    setLookup({ key: '', status: 'loading', url: '' });
    setAttempt((n) => n + 1);
  };

  if (savedUrl) return { status: 'ready', url: savedUrl, retry };
  if (!needsLookup) return { status: 'missing', url: '', retry };
  if (lookup.key !== lookupKey) return { status: 'loading', url: '', retry };
  return { ...lookup, retry };
}

function ClipPlayerHeader({ song, startSec, clipDuration, isPlaying, onToggle, disabled }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
          {song.provider === 'youtube' ? 'YouTube' : '30s Preview'} • {formatSeconds(startSec)} –{' '}
          {formatSeconds(startSec + clipDuration)} ({clipDuration}s)
        </div>
        <div className="text-xs font-bold text-amber-50 truncate">{song.title}</div>
        <div className="text-[11px] text-amber-200/75 truncate">{song.artist}</div>
      </div>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#1c130e] text-[11px] font-bold flex items-center gap-1.5 shrink-0 shadow disabled:opacity-50"
      >
        {isPlaying ? (
          <>
            <Square className="w-3 h-3 fill-current" />
            <span>Stop</span>
          </>
        ) : (
          <>
            <Play className="w-3 h-3 fill-current" />
            <span>Play {clipDuration}s</span>
          </>
        )}
      </button>
    </div>
  );
}

function ClipProgressBar({ elapsed, total }) {
  return (
    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
      <div
        className="h-full bg-amber-400 transition-all duration-200"
        style={{ width: `${Math.min(100, (elapsed / Math.max(1, total)) * 100)}%` }}
      />
    </div>
  );
}

function AudioClipPlayer({ song, previewUrl, startSec, clipDuration, autoPlay, onClipSource, onBroken }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [fileSeconds, setFileSeconds] = useState(0);
  const [playError, setPlayError] = useState('');

  // The clip window can never run past the end of the preview file
  const start = fileSeconds
    ? Math.min(startSec, Math.max(0, fileSeconds - clipDuration))
    : startSec;
  const end = start + clipDuration;
  const length = fileSeconds ? Math.min(clipDuration, fileSeconds - start) : clipDuration;

  // play() is called straight from the tap, which iPhone Safari requires
  const playClip = () => {
    const el = audioRef.current;
    if (!el) return;
    setPlayError('');
    setElapsed(0);
    el.currentTime = start;
    el.play()?.catch((err) => {
      if (err?.name === 'AbortError') return;
      setPlayError(
        err?.name === 'NotAllowedError'
          ? 'Tap Play to hear the clip.'
          : 'This browser could not play the preview.'
      );
    });
  };

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.pause();
    if (el.readyState > 0) el.currentTime = start;
    setElapsed(0);
  }, [startSec, clipDuration]);

  useEffect(() => {
    const el = audioRef.current;
    if (autoPlay) playClip();
    return () => el?.pause();
  }, []);

  const handleMetadata = () => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(el.duration)) return;
    const total = Math.round(el.duration);
    setFileSeconds(total);
    const safeStart = Math.min(startSec, Math.max(0, total - clipDuration));
    if (Math.abs(el.currentTime - safeStart) > 0.5) el.currentTime = safeStart;
    onClipSource?.({ durationSec: total, previewUrl });
  };

  const handleTimeUpdate = () => {
    const el = audioRef.current;
    if (!el || el.paused) return;
    if (el.currentTime >= end - 0.05) {
      el.pause();
      el.currentTime = start;
      setElapsed(length);
      return;
    }
    setElapsed(Math.max(0, el.currentTime - start));
  };

  return (
    <div className="p-3 rounded-2xl bg-black/55 border border-amber-300/25 space-y-2">
      <ClipPlayerHeader
        song={song}
        startSec={start}
        clipDuration={clipDuration}
        isPlaying={isPlaying}
        onToggle={() => (isPlaying ? audioRef.current?.pause() : playClip())}
      />
      <audio
        ref={audioRef}
        src={previewUrl}
        preload="metadata"
        playsInline
        onLoadedMetadata={handleMetadata}
        onTimeUpdate={handleTimeUpdate}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          setPlayError('The preview file could not be loaded.');
          onBroken?.();
        }}
      />
      <ClipProgressBar elapsed={elapsed} total={length} />
      {playError && <p className="text-[11px] text-rose-300">{playError}</p>}
    </div>
  );
}

let youTubeApiPromise = null;

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youTubeApiPromise) {
    youTubeApiPromise = new Promise((resolve, reject) => {
      const previousReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        previousReady?.();
        resolve(window.YT);
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.onerror = () => {
        youTubeApiPromise = null;
        script.remove();
        reject(new Error('YouTube unavailable'));
      };
      document.head.appendChild(script);
    });
  }
  return youTubeApiPromise;
}

function YouTubeClipPlayer({ song, startSec, clipDuration, autoPlay, onClipSource }) {
  const videoId = song.youtubeId;
  const hostRef = useRef(null);
  const playerRef = useRef(null);
  const recueTimerRef = useRef(null);
  const clipRef = useRef(null);
  clipRef.current = { videoId, startSeconds: startSec, endSeconds: startSec + clipDuration };
  const onClipSourceRef = useRef(onClipSource);
  onClipSourceRef.current = onClipSource;

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    let cancelled = false;
    let player = null;
    let reported = false;
    const host = hostRef.current;

    const reportDetails = () => {
      const total = Math.floor(player?.getDuration?.() || 0);
      if (reported || total <= 0) return;
      reported = true;
      const data = player.getVideoData?.() || {};
      onClipSourceRef.current?.({ durationSec: total, title: data.title, artist: data.author });
    };

    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !host) return;
        // YouTube replaces this node with its iframe, so React must not own it
        const mount = document.createElement('div');
        host.appendChild(mount);
        player = new YT.Player(mount, {
          width: '100%',
          height: '200',
          videoId,
          playerVars: { playsinline: 1, rel: 0 },
          events: {
            onReady: () => {
              if (cancelled) return;
              playerRef.current = player;
              setIsReady(true);
              if (autoPlay) player.loadVideoById({ ...clipRef.current });
              else player.cueVideoById({ ...clipRef.current });
              reportDetails();
            },
            onStateChange: (e) => {
              if (cancelled) return;
              setIsPlaying(e.data === 1);
              reportDetails();
              if (e.data === 0) player.cueVideoById({ ...clipRef.current });
            },
            onError: () => {
              if (cancelled) return;
              setErrorText(
                'This video cannot be played here (its owner may block embedding). Try another upload of the song.'
              );
              onClipSourceRef.current?.({ durationSec: 0 });
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) setErrorText('Could not load the YouTube player.');
      });

    return () => {
      cancelled = true;
      clearTimeout(recueTimerRef.current);
      playerRef.current = null;
      player?.destroy?.();
      if (host) host.innerHTML = '';
    };
  }, [videoId]);

  // Moving the sliders re-cues the video on the new window
  useEffect(() => {
    if (!playerRef.current) return;
    clearTimeout(recueTimerRef.current);
    recueTimerRef.current = setTimeout(() => {
      playerRef.current?.cueVideoById({ ...clipRef.current });
      setElapsed(0);
    }, 350);
  }, [startSec, clipDuration]);

  // Enforce the end of the clip, even if playback was started from the video itself
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      const now = player.getCurrentTime();
      const { startSeconds, endSeconds } = clipRef.current;
      setElapsed(Math.min(endSeconds - startSeconds, Math.max(0, now - startSeconds)));
      if (now >= endSeconds) player.cueVideoById({ ...clipRef.current });
    }, 200);
    return () => clearInterval(interval);
  }, [isPlaying]);

  const togglePlay = () => {
    const player = playerRef.current;
    if (!player) return;
    clearTimeout(recueTimerRef.current);
    if (isPlaying) {
      player.pauseVideo();
    } else {
      setElapsed(0);
      player.loadVideoById({ ...clipRef.current });
    }
  };

  return (
    <div className="p-3 rounded-2xl bg-black/55 border border-amber-300/25 space-y-2">
      <ClipPlayerHeader
        song={song}
        startSec={startSec}
        clipDuration={clipDuration}
        isPlaying={isPlaying}
        onToggle={togglePlay}
        disabled={!isReady || Boolean(errorText)}
      />
      <div ref={hostRef} className="w-full min-h-[200px] rounded-xl overflow-hidden bg-black" />
      <ClipProgressBar elapsed={elapsed} total={clipDuration} />
      {errorText && <p className="text-[11px] text-rose-300">{errorText}</p>}
    </div>
  );
}

function SpotifyEmbed({ song, compact }) {
  return (
    <div className="rounded-2xl overflow-hidden border border-emerald-400/30 bg-[#121212] shadow-lg">
      <div className="px-3 py-1.5 bg-emerald-950/70 border-b border-emerald-400/20 flex items-center justify-between text-[10px]">
        <span className="font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
          <Disc3 className="w-3.5 h-3.5" />
          <span>Spotify Player</span>
        </span>
        <a
          href={`https://open.spotify.com/track/${song.spotifyTrackId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-emerald-200/80 hover:text-emerald-100 flex items-center gap-1"
        >
          <span>Open App</span>
          <ExternalLink className="w-2.5 h-2.5" />
        </a>
      </div>
      <iframe
        title={`Spotify Player - ${song.title}`}
        src={`https://open.spotify.com/embed/track/${song.spotifyTrackId}?utm_source=generator&theme=0`}
        width="100%"
        height={compact ? '80' : '152'}
        frameBorder="0"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        className="block w-full"
      />
    </div>
  );
}

function EmbeddedStudioSongPlayer({ song, autoPlay = false, compact = false, onClipSource }) {
  const [deadUrl, setDeadUrl] = useState('');
  const preview = useSongPreview(song, deadUrl);
  const isYouTube = song?.provider === 'youtube';
  const hasNoPreview = !isYouTube && (preview.status === 'missing' || preview.status === 'error');

  // Tell the composer there is nothing to cut
  useEffect(() => {
    if (hasNoPreview) onClipSource?.({ durationSec: 0 });
  }, [hasNoPreview]);

  if (!song) return null;

  const clipDuration = Math.min(
    MAX_CLIP_SECONDS,
    Math.max(MIN_CLIP_SECONDS, Math.floor(song.clipDuration || MAX_CLIP_SECONDS))
  );
  // Older letters measured startSec against the full song, which means nothing
  // inside a short preview, so those start from the beginning.
  const startSec =
    isYouTube || song.clipSource === 'preview' ? Math.max(0, Math.floor(song.startSec || 0)) : 0;

  if (isYouTube) {
    return (
      <YouTubeClipPlayer
        key={song.youtubeId}
        song={song}
        startSec={startSec}
        clipDuration={clipDuration}
        autoPlay={autoPlay}
        onClipSource={onClipSource}
      />
    );
  }

  if (preview.status === 'ready') {
    return (
      <AudioClipPlayer
        key={preview.url}
        song={song}
        previewUrl={preview.url}
        startSec={startSec}
        clipDuration={clipDuration}
        autoPlay={autoPlay}
        onClipSource={onClipSource}
        onBroken={() => setDeadUrl(preview.url)}
      />
    );
  }

  if (preview.status === 'loading') {
    return (
      <div className="p-3 rounded-2xl bg-black/55 border border-amber-300/25 text-[11px] text-amber-200/80">
        Finding a playable preview...
      </div>
    );
  }

  if (song.spotifyTrackId) return <SpotifyEmbed song={song} compact={compact} />;

  return (
    <div className="p-3 rounded-2xl bg-black/55 border border-amber-300/25 text-[11px] text-amber-200/80 space-y-1.5">
      <div>
        {preview.status === 'error'
          ? 'Could not reach the preview service.'
          : 'No playable preview found for this title. Search for it by name, or paste a YouTube link.'}
      </div>
      {preview.status === 'error' && (
        <button type="button" onClick={preview.retry} className="font-bold text-amber-300 underline">
          Try again
        </button>
      )}
    </div>
  );
}

// ============================================================================
// 3. CATALOG METADATA & CUSTOM SVG THUMBNAIL ARTWORK
// ============================================================================

const TREE_STYLES = [
  { id: 'fraser', name: 'Meet Me at Christmas', subtitle: 'Lush, full-bodied fir with beautifully layered emerald branches', thumbnailUrl: '' },
  { id: 'pinecone', name: 'Where the Pines Grow', subtitle: 'Woodland-inspired pine adorned with pinecones', thumbnailUrl: '' },
  { id: 'spruce', name: 'Blue December Skies', subtitle: 'Silvery blue spruce with delicate, cool-toned foliage', thumbnailUrl: '' },
  { id: 'flocked', name: 'A Winter to Remember', subtitle: 'Deep-green evergreen dusted with soft, snowy accents', thumbnailUrl: '' },
  { id: 'nordic', name: 'Somewhere in December', subtitle: 'Slender fir with a graceful silhouette and delicate foliage', thumbnailUrl: '' },
];

const TOPPER_STYLES = [
  { id: 'star', name: 'Written in the Stars', subtitle: 'An intricate golden star with delicate openwork detailing', thumbnailUrl: '' },
  { id: 'bow', name: 'Tied with Love', subtitle: 'A sculpted bronze ribbon with softly curved, elegant loops', thumbnailUrl: '' },
  { id: 'finial', name: 'A Wish for Christmas', subtitle: 'An ornate golden spire crowned with a petite star', thumbnailUrl: '' },
  { id: 'embossedStar', name: 'The Stars We Keep', subtitle: 'A five-point star with beautifully embossed brass details', thumbnailUrl: '' },
  { id: 'bethlehemStar', name: "Heaven Knows It's Christmas", subtitle: 'An eight-point star crafted bronze and ivory glass', thumbnailUrl: '' },
  { id: 'none', name: 'Natural Crown', subtitle: 'No tree topper', thumbnailUrl: '' },
];

const ORNAMENT_TYPES = [
  { id: 'velvet', name: "Merry Christmas, Please Don't Call", subtitle: 'Deep red baubles, for all the things left unsaid and the goodbyes never quite finished', thumbnailUrl: '' },
  { id: 'green', name: 'The Way I Remember You', subtitle: 'Forest-green baubles, holding memories of someone who once made every winter feel like home', thumbnailUrl: '' },
  { id: 'gold', name: 'A Little More Christmas', subtitle: 'Champagne-gold baubles for the wish of having just one more holiday together, before everything became a memory', thumbnailUrl: '' },
  { id: 'berry', name: 'Winterberry Pick', subtitle: 'Scarlet berries nestled among evergreen sprigs, recalling a kiss that became nothing', thumbnailUrl: '' },
];

const GIFT_LAYOUT_OPTIONS = [
  { id: 'cluster', name: 'Cozy Corner Cluster', subtitle: 'Intimate 4-box grouping on right', thumbnailUrl: '' },
  { id: 'crescent', name: 'Crescent Skirt Wrap', subtitle: 'Sweeping arc of 7 boxes & hatbox', thumbnailUrl: '' },
  { id: 'abundant', name: 'Grand Christmas Morning', subtitle: 'Tiered stacks & festive gift bags', thumbnailUrl: '' },
];

const ENVELOPE_DESIGNS = [
  {
    id: 'crimson',
    name: 'The Last Christmas Letter',
    bgClass: 'from-[#7a1626] via-[#5c0e1b] to-[#3d0710]',
    borderClass: 'border-[#d4af37]/60',
    accentColor: '#d4af37',
    flapColor: '#691120',
    sealBg: '#c99a2e',
    tagText: 'Until December Ends',
  },
  {
    id: 'midnight',
    name: 'Midnight, My Dear',
    bgClass: 'from-[#16243d] via-[#0f192b] to-[#09101c]',
    borderClass: 'border-[#e6c875]/60',
    accentColor: '#f3d98b',
    flapColor: '#1d2f4f',
    sealBg: '#d9b54a',
    tagText: 'Wishes Left Behind',
  },
  {
    id: 'kraft',
    name: 'The Little Things We Left',
    bgClass: 'from-[#b58d63] via-[#9c754d] to-[#7d5b38]',
    borderClass: 'border-[#4a3219]/60',
    accentColor: '#2d5a36',
    flapColor: '#a67f56',
    sealBg: '#9e1b2c',
    tagText: 'Somewhere in Winter',
  },
  {
    id: 'ivory',
    name: 'With Love, Until Next Winter',
    bgClass: 'from-[#f4ede2] via-[#e8decb] to-[#d9ccb4]',
    borderClass: 'border-[#1d5e3a]/50',
    accentColor: '#1d5e3a',
    flapColor: '#ede3d3',
    sealBg: '#1d5e3a',
    tagText: 'To Someone',
  },
];

function ThumbnailArtwork({ category, id, thumbnailUrl }) {
  if (thumbnailUrl) {
    return (
      <img
        src={thumbnailUrl}
        alt={id}
        className="w-full h-full object-cover rounded-lg"
      />
    );
  }

  if (category === 'tree') {
    const configs = {
      fraser: { c1: '#1a5c32', c2: '#0f3d20', snow: false, cones: false, slim: false },
      pinecone: { c1: '#23592d', c2: '#14381b', snow: false, cones: true, slim: false },
      spruce: { c1: '#487a78', c2: '#2c5250', snow: false, cones: false, slim: false },
      flocked: { c1: '#2a593c', c2: '#183824', snow: true, cones: false, slim: false },
      nordic: { c1: '#1f5430', c2: '#11331c', snow: false, cones: false, slim: true },
    };
    const cfg = configs[id] || configs.fraser;
    const w = cfg.slim ? 24 : 36;
    return (
      <svg viewBox="0 0 80 80" className="w-full h-full">
        <defs>
          <radialGradient id={`bg-${id}`} cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor="#3b2616" />
            <stop offset="100%" stopColor="#17100b" />
          </radialGradient>
        </defs>
        <rect width="80" height="80" rx="10" fill={`url(#bg-${id})`} />
        <rect x="36" y="60" width="8" height="10" rx="1" fill="#4a2e18" />
        {[0, 1, 2, 3].map((tier) => {
          const yTop = 14 + tier * 11;
          const yBot = yTop + 17;
          const halfW = (tier + 1) * (w / 4.2) + 4;
          return (
            <g key={tier}>
              <polygon
                points={`40,${yTop} ${40 - halfW},${yBot} ${40 + halfW},${yBot}`}
                fill={tier % 2 === 0 ? cfg.c1 : cfg.c2}
              />
              {cfg.snow && (
                <polygon
                  points={`40,${yTop} ${40 - halfW * 0.72},${yTop + 8} ${40 + halfW * 0.72},${yTop + 8}`}
                  fill="#eef6fa"
                  opacity="0.92"
                />
              )}
              {cfg.cones && tier > 0 && (
                <>
                  <ellipse cx={40 - halfW * 0.45} cy={yBot - 3} rx="2.3" ry="3.2" fill="#6e4222" />
                  <ellipse cx={40 + halfW * 0.45} cy={yBot - 3} rx="2.3" ry="3.2" fill="#6e4222" />
                </>
              )}
            </g>
          );
        })}
        <circle cx="40" cy="12" r="2.2" fill="#f5c84c" />
      </svg>
    );
  }

  if (category === 'topper') {
    return (
      <svg viewBox="0 0 80 80" className="w-full h-full">
        <rect width="80" height="80" rx="10" fill="#1b1410" />
        {id === 'star' && (
          <g stroke="#e6be53" strokeWidth="2.2" fill="none">
            <path d="M35 66 Q40 64 45 66 M34 62 Q40 60 46 62 M36 58 Q40 56 44 58 M40 58 L40 51" />
            <polygon
              points="40,12 46,28 63,28 49,38 54,54 40,44 26,54 31,38 17,28 34,28"
              fill="#f3d26b"
              fillOpacity="0.22"
            />
            <polygon
              points="40,21 43,30 52,30 45,35 47,44 40,39 33,44 35,35 28,30 37,30"
              fill="#e6be53"
            />
          </g>
        )}
        {id === 'bow' && (
          <g fill="none" stroke="#c48347" strokeWidth="3.2" strokeLinecap="round">
            <path d="M36 66 Q40 64 44 66 M35 61 Q40 59 45 61 M40 61 L40 42" strokeWidth="2" />
            <path d="M40 35 C22 16, 12 32, 38 37" fill="#a86832" fillOpacity="0.35" />
            <path d="M40 35 C58 16, 68 32, 42 37" fill="#a86832" fillOpacity="0.35" />
            <path d="M38 38 L22 60 M42 38 L58 60" strokeWidth="3.5" />
            <rect x="36" y="31" width="8" height="8" rx="2" fill="#d49559" stroke="none" />
          </g>
        )}
        {id === 'finial' && (
          <g fill="#e6be53" stroke="#b58924" strokeWidth="1.2">
            <path d="M35 68 L45 68 M36 64 L44 64 M37 60 L43 60" stroke="#e6be53" strokeWidth="2" />
            <circle cx="40" cy="49" r="9" />
            <path d="M37 40 L38 28 L42 28 L43 40 Z" />
            <circle cx="40" cy="24" r="4.5" />
            <polygon points="40,8 42,15 49,17 42,19 40,26 38,19 31,17 38,15" />
          </g>
        )}
        {id === 'embossedStar' && (
          <g>
            <path d="M37 51 L43 51 L44 68 L36 68 Z" fill="#d4a738" />
            <polygon
              points="40,10 47,27 65,27 51,38 56,55 40,44 24,55 29,38 15,27 33,27"
              fill="#f0c854"
              stroke="#b8881e"
              strokeWidth="1.5"
            />
            <path
              d="M40 16 L40 44 M21 29 L59 29 M28 50 L52 29"
              stroke="#fff0b3"
              strokeWidth="1"
              opacity="0.75"
            />
          </g>
        )}
        {id === 'bethlehemStar' && (
          <g>
            <path d="M35 68 L45 68 M36 63 L44 63 M37 58 L43 58 M40 58 L40 52" stroke="#b5844c" strokeWidth="1.8" />
            <polygon
              points="40,6 44,26 54,19 47,29 67,33 47,37 54,47 44,40 40,56 36,40 26,47 33,37 13,33 33,29 26,19 36,26"
              fill="#dbe9f4"
              fillOpacity="0.82"
              stroke="#9c6b36"
              strokeWidth="1.8"
            />
            <line x1="40" y1="6" x2="40" y2="56" stroke="#855828" strokeWidth="1.2" />
            <line x1="13" y1="33" x2="67" y2="33" stroke="#855828" strokeWidth="1.2" />
          </g>
        )}
        {id === 'none' && (
          <g stroke="#7a6b5d" strokeWidth="2" fill="none">
            <circle cx="40" cy="40" r="18" strokeDasharray="4 4" />
            <path d="M32 48 L40 26 L48 48 Z" stroke="#2d633e" fill="#1e472b" />
          </g>
        )}
      </svg>
    );
  }

  if (category === 'ornament') {
    const styles = {
      velvet: { fill: '#99172d', hi: '#c93850', isBerry: false },
      green: { fill: '#166338', hi: '#3aa368', isBerry: false },
      gold: { fill: '#cfa33a', hi: '#fae08c', isBerry: false },
      berry: { fill: '#c4182c', hi: '#ff6678', isBerry: true },
    };
    const st = styles[id] || styles.velvet;
    return (
      <svg viewBox="0 0 80 80" className="w-full h-full">
        <rect width="80" height="80" rx="10" fill="#1a1410" />
        {!st.isBerry ? (
          <g>
            <path d="M40 12 L40 21" stroke="#d4af37" strokeWidth="2" />
            <rect x="35" y="20" width="10" height="5" rx="1.5" fill="#d4af37" />
            <circle cx="40" cy="44" r="20" fill={st.fill} />
            <ellipse cx="33" cy="36" rx="5" ry="7" fill={st.hi} opacity="0.45" transform="rotate(-25 33 36)" />
          </g>
        ) : (
          <g>
            <path d="M24 58 Q40 44 56 24" stroke="#285936" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <path d="M34 49 L25 38 M44 39 L55 43 M47 33 L39 22" stroke="#285936" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="25" cy="37" r="5" fill="#c9182b" />
            <circle cx="56" cy="43" r="5.2" fill="#b51223" />
            <circle cx="39" cy="21" r="4.8" fill="#d91e32" />
            <circle cx="56" cy="23" r="4.5" fill="#c9182b" />
            <circle cx="43" cy="46" r="5" fill="#a80f20" />
            <circle cx="23.5" cy="35.5" r="1.4" fill="#ff99a4" />
            <circle cx="54.5" cy="41.5" r="1.4" fill="#ff99a4" />
            <circle cx="37.5" cy="19.5" r="1.4" fill="#ff99a4" />
          </g>
        )}
      </svg>
    );
  }

  if (category === 'giftLayout') {
    return (
      <svg viewBox="0 0 80 80" className="w-full h-full">
        <rect width="80" height="80" rx="10" fill="#1b1410" />
        <circle cx="40" cy="38" r="26" fill="#5e1320" stroke="#d4af37" strokeWidth="1" opacity="0.7" />
        <circle cx="40" cy="38" r="7" fill="#2d1a0e" />

        {id === 'cluster' && (
          <g>
            <rect x="44" y="42" width="15" height="13" rx="2" fill="#96192c" stroke="#e0b748" strokeWidth="1.2" />
            <rect x="52" y="34" width="12" height="11" rx="2" fill="#194f30" stroke="#f2e8d5" strokeWidth="1.2" />
            <rect x="40" y="51" width="11" height="9" rx="1.5" fill="#cfa544" stroke="#751223" strokeWidth="1" />
          </g>
        )}

        {id === 'crescent' && (
          <g>
            <rect x="15" y="42" width="12" height="10" rx="2" fill="#194f30" stroke="#f2e8d5" strokeWidth="1.1" />
            <rect x="25" y="51" width="13" height="11" rx="2" fill="#96192c" stroke="#e0b748" strokeWidth="1.1" />
            <circle cx="43" cy="57" r="6" fill="#cfa544" stroke="#751223" strokeWidth="1.1" />
            <rect x="51" y="48" width="13" height="10" rx="2" fill="#96192c" stroke="#e0b748" strokeWidth="1.1" />
            <rect x="56" y="37" width="10" height="9" rx="1.5" fill="#f2e8d5" stroke="#96192c" strokeWidth="1.1" />
          </g>
        )}

        {id === 'abundant' && (
          <g>
            <rect x="13" y="36" width="13" height="11" rx="2" fill="#96192c" stroke="#e0b748" strokeWidth="1" />
            <rect x="16" y="46" width="14" height="12" rx="2" fill="#194f30" stroke="#f2e8d5" strokeWidth="1" />
            <rect x="20" y="42" width="9" height="8" rx="1.5" fill="#cfa544" stroke="#751223" strokeWidth="1" />
            <rect x="31" y="53" width="16" height="12" rx="2" fill="#96192c" stroke="#e0b748" strokeWidth="1" />
            <rect x="35" y="48" width="10" height="8" rx="1.5" fill="#f2e8d5" stroke="#194f30" strokeWidth="1" />
            <rect x="49" y="50" width="14" height="12" rx="2" fill="#cfa544" stroke="#751223" strokeWidth="1" />
            <rect x="53" y="38" width="13" height="11" rx="2" fill="#194f30" stroke="#f2e8d5" strokeWidth="1" />
          </g>
        )}
      </svg>
    );
  }

  return null;
}

// ============================================================================
// 4. PROCEDURAL TEXTURES FOR REALISTIC NEEDLES, LIGHT GLOWS, WOOD & BRICK
// ============================================================================

function createPineSprayTexture(style) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const palettes = {
    fraser: { stem: '#472c18', dark: '#0d3018', mid: '#184d28', tip: '#296e3c', snow: 0.04 },
    pinecone: { stem: '#4f3019', dark: '#123618', mid: '#1f5427', tip: '#35783e', snow: 0.02 },
    spruce: { stem: '#4a3525', dark: '#234746', mid: '#386b68', tip: '#6aa19e', snow: 0.12 },
    flocked: { stem: '#472e1c', dark: '#143822', mid: '#235436', tip: '#397350', snow: 0.78 },
    nordic: { stem: '#472d19', dark: '#0f331b', mid: '#1b4f2b', tip: '#2c6e40', snow: 0.05 },
  };
  const pal = palettes[style] || palettes.fraser;

  function drawTwig(x0, y0, x1, y1, needleLen, density, widthScale = 1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    ctx.strokeStyle = pal.stem;
    ctx.lineWidth = 3.2 * widthScale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    const steps = Math.floor(len * density);
    for (let i = 0; i <= steps; i++) {
      const t = i / Math.max(steps, 1);
      const px = x0 + dx * t;
      const py = y0 + dy * t;
      const taper = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.85 + 0.25);
      const nLen = needleLen * (0.45 + 0.65 * taper);

      [-1, 1].forEach((side) => {
        for (let layer = 0; layer < 2; layer++) {
          const spread = (0.48 + layer * 0.24 + ((i * 13 + layer * 7) % 5) * 0.03) * side;
          const nAngle = angle + spread;
          const nx = px + Math.cos(nAngle) * nLen * (layer === 0 ? 1 : 0.82);
          const ny = py + Math.sin(nAngle) * nLen * (layer === 0 ? 1 : 0.82);

          ctx.strokeStyle = t > 0.72 ? pal.tip : layer === 0 ? pal.mid : pal.dark;
          ctx.lineWidth = (2.2 - layer * 0.4) * widthScale;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(nx, ny);
          ctx.stroke();

          if (pal.snow > 0.05 && ((i + layer) % 3 === 0 || pal.snow > 0.5)) {
            const snowFactor = Math.min(1, pal.snow * (0.65 + t * 0.55));
            if (snowFactor > 0.18) {
              ctx.strokeStyle = `rgba(238, 246, 253, ${0.55 + snowFactor * 0.42})`;
              ctx.lineWidth = 2.4 * widthScale * snowFactor;
              ctx.beginPath();
              ctx.moveTo(px + (nx - px) * 0.25, py + (ny - py) * 0.25);
              ctx.lineTo(nx, ny);
              ctx.stroke();
            }
          }
        }
      });
    }
  }

  drawTwig(128, 248, 128, 18, 36, 0.46, 1.15);
  drawTwig(128, 212, 42, 138, 26, 0.42, 0.92);
  drawTwig(128, 212, 214, 138, 26, 0.42, 0.92);
  drawTwig(128, 162, 48, 88, 24, 0.42, 0.88);
  drawTwig(128, 162, 208, 88, 24, 0.42, 0.88);
  drawTwig(128, 110, 68, 46, 21, 0.4, 0.82);
  drawTwig(128, 110, 188, 46, 21, 0.4, 0.82);
  drawTwig(128, 64, 94, 22, 17, 0.38, 0.74);
  drawTwig(128, 64, 162, 22, 17, 0.38, 0.74);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createLightGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const cx = 64;
  const cy = 64;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.16, 'rgba(255, 248, 225, 0.85)');
  grad.addColorStop(0.4, 'rgba(255, 235, 190, 0.28)');
  grad.addColorStop(0.72, 'rgba(255, 220, 160, 0.06)');
  grad.addColorStop(1, 'rgba(255, 220, 160, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  ctx.save();
  ctx.translate(cx, cy);
  for (let r = 0; r < 2; r++) {
    ctx.rotate((r * Math.PI) / 2);
    const rayGrad = ctx.createLinearGradient(-56, 0, 56, 0);
    rayGrad.addColorStop(0, 'rgba(255,255,255,0)');
    rayGrad.addColorStop(0.42, 'rgba(255,255,255,0.22)');
    rayGrad.addColorStop(0.5, 'rgba(255,255,255,0.75)');
    rayGrad.addColorStop(0.58, 'rgba(255,255,255,0.22)');
    rayGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rayGrad;
    ctx.fillRect(-56, -1.5, 112, 3);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWoodPlankTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#522f18';
  ctx.fillRect(0, 0, 512, 512);

  const planks = 8;
  const plankH = 512 / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    const shade = ((p * 7) % 5) * 4 - 8;
    ctx.fillStyle = `rgb(${86 + shade}, ${50 + Math.round(shade * 0.6)}, ${26 + Math.round(shade * 0.4)})`;
    ctx.fillRect(0, y, 512, plankH - 2);

    ctx.strokeStyle = 'rgba(30, 14, 5, 0.28)';
    ctx.lineWidth = 1.25;
    for (let g = 0; g < 8; g++) {
      ctx.beginPath();
      const gy = y + 5 + g * 7.2;
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + 2.5, 340, gy - 2.5, 512, gy);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255, 214, 170, 0.06)';
    ctx.fillRect(0, y + 1, 512, 2);

    ctx.fillStyle = '#261308';
    ctx.fillRect(0, y + plankH - 2, 512, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

function createWoodBumpTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  const planks = 8;
  const plankH = 256 / planks;
  for (let p = 0; p < planks; p++) {
    const y = p * plankH;
    ctx.fillStyle = '#202020';
    ctx.fillRect(0, y + plankH - 2, 256, 2);
    ctx.strokeStyle = 'rgba(105, 105, 105, 0.45)';
    ctx.lineWidth = 1;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 4 + g * 4.5);
      ctx.lineTo(256, y + 4 + g * 4.5);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  return tex;
}

function createBrickTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#8f7d6b';
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rowH = 256 / rows;
  const colW = 256 / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + offset + 2;
      const by = r * rowH + 2;
      const tone = ((r * 7 + c * 13) % 5) * 5;
      ctx.fillStyle = `rgb(${128 + tone}, ${58 + Math.round(tone * 0.5)}, ${44 + Math.round(tone * 0.4)})`;
      ctx.fillRect(bx, by, colW - 4, rowH - 4);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

// ============================================================================
// 5. PROCEDURAL TREE PROFILE & ORNAMENT HELPERS
// ============================================================================

function getTreeRadiusAt(treeStyle, t) {
  const tierUndulation = 0.08 * Math.sin(t * Math.PI * 15);
  switch (treeStyle) {
    case 'nordic':
      return 1.15 * Math.pow(1 - t, 0.9) + 0.05 + tierUndulation * 0.6;
    case 'spruce':
      return 1.66 * Math.pow(1 - t, 0.84) + 0.06 + tierUndulation * 1.1;
    case 'flocked':
      return 1.64 * Math.pow(1 - t, 0.86) + 0.06 + tierUndulation * 0.8;
    case 'pinecone':
      return 1.62 * Math.pow(1 - t, 0.85) + 0.06 + tierUndulation * 0.95;
    case 'fraser':
    default:
      return 1.58 * Math.pow(1 - t, 0.86) + 0.06 + tierUndulation * 0.75;
  }
}

function generateDefaultOrnaments(treeStyle = 'fraser') {
  const items = [];
  const types = ['velvet', 'gold', 'green', 'berry', 'velvet', 'gold'];
  const count = 28;
  for (let i = 0; i < count; i++) {
    const t = 0.07 + (i / count) * 0.78;
    const angle = i * 2.39996;
    const y = 0.54 + t * 3.65;
    const r = getTreeRadiusAt(treeStyle, t) * 0.97 + 0.025;
    const nx = Math.cos(angle);
    const nz = Math.sin(angle);
    items.push({
      id: `init-orn-${Date.now()}-${i}`,
      type: types[i % types.length],
      position: [nx * r, y, nz * r],
      normal: [nx * 0.92, 0.35, nz * 0.92],
      scale: 0.94 + (i % 3) * 0.1,
    });
  }
  return items;
}

// ============================================================================
// 6. PURE THREE.JS 3D SCENE BUILDERS
// ============================================================================

function clearGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (child.children && child.children.length > 0) {
      clearGroup(child);
    }
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => {
          if (m.map) m.map.dispose();
          if (m.bumpMap) m.bumpMap.dispose();
          m.dispose();
        });
      } else {
        if (child.material.map) child.material.map.dispose();
        if (child.material.bumpMap) child.material.bumpMap.dispose();
        child.material.dispose();
      }
    }
  }
}

function createProceduralEnvTexture(renderer, mode) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const skyColor = mode === 'indoor' ? 0xffe4c4 : 0x1e3554;
  const groundColor = mode === 'indoor' ? 0x5c361a : 0xdde9f5;
  const hemi = new THREE.HemisphereLight(skyColor, groundColor, 2.2);
  envScene.add(hemi);

  const warmOrb = new THREE.Mesh(
    new THREE.SphereGeometry(2, 16, 16),
    new THREE.MeshBasicMaterial({ color: mode === 'indoor' ? 0xffd28a : 0x9ec5eb })
  );
  warmOrb.position.set(5, 6, 5);
  envScene.add(warmOrb);

  const renderTarget = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return renderTarget.texture;
}

function buildTopperGroup(style) {
  const root = new THREE.Group();
  if (style === 'none') return root;

  const wireColor =
    style === 'bow' || style === 'bethlehemStar' ? 0xa66832 : 0xe0b84c;
  const wireMat = new THREE.MeshStandardMaterial({
    color: wireColor,
    metalness: 0.88,
    roughness: 0.24,
  });

  if (style === 'embossedStar') {
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xe3b946,
      metalness: 0.92,
      roughness: 0.2,
    });
    const baseCone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.048, 0.2, 20),
      coneMat
    );
    baseCone.position.set(0, 0.1, 0);
    root.add(baseCone);
  } else {
    const coilGroup = new THREE.Group();
    coilGroup.position.set(0, 0.02, 0);
    for (let ring = 0; ring < 5; ring++) {
      const r = 0.1 - ring * 0.014;
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.0085, 8, 24),
        wireMat
      );
      torus.position.set(0, ring * 0.03, 0);
      torus.rotation.set(Math.PI / 2 + 0.08, 0, 0);
      coilGroup.add(torus);
    }
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.011, 0.12, 8),
      wireMat
    );
    stem.position.set(0, 0.16, 0);
    coilGroup.add(stem);
    root.add(coilGroup);
  }

  if (style === 'star') {
    const starGroup = new THREE.Group();
    starGroup.position.set(0, 0.4, 0);

    const glow = new THREE.PointLight(0xffd86b, 0.95, 2.6, 2);
    starGroup.add(glow);

    const barMat = new THREE.MeshStandardMaterial({
      color: 0xf2cc59,
      emissive: 0x8a6210,
      emissiveIntensity: 0.35,
      metalness: 0.92,
      roughness: 0.18,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xffe285,
      emissive: 0xa87914,
      emissiveIntensity: 0.45,
      metalness: 0.95,
      roughness: 0.15,
    });

    for (let i = 0; i < 5; i++) {
      const a1 = (i * 2 * Math.PI) / 5 + Math.PI / 2;
      const a2 = ((i + 2) * 2 * Math.PI) / 5 + Math.PI / 2;
      const R = 0.24;
      const x1 = Math.cos(a1) * R;
      const y1 = Math.sin(a1) * R;
      const x2 = Math.cos(a2) * R;
      const y2 = Math.sin(a2) * R;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ang = Math.atan2(y2 - y1, x2 - x1);

      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0075, len, 8), barMat);
      bar.position.set(mx, my, 0);
      bar.rotation.set(0, 0, ang);
      starGroup.add(bar);

      const accent = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), tipMat);
      accent.position.set(x1 * 0.72, y1 * 0.72, 0.015);
      accent.rotation.set(0, 0, a1);
      starGroup.add(accent);
    }

    const inner1 = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.105, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffe58f,
        emissive: 0xb38017,
        emissiveIntensity: 0.5,
        metalness: 0.92,
        roughness: 0.15,
      })
    );
    starGroup.add(inner1);

    const inner2 = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshStandardMaterial({
        color: 0xf2c44e,
        emissive: 0x8f630d,
        emissiveIntensity: 0.4,
        metalness: 0.92,
        roughness: 0.2,
      })
    );
    inner2.rotation.set(0, 0, Math.PI / 4);
    starGroup.add(inner2);

    root.add(starGroup);
  } else if (style === 'bow') {
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.32, 0);

    const knot = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.07),
      new THREE.MeshStandardMaterial({ color: 0x9e622f, metalness: 0.82, roughness: 0.32 })
    );
    bowGroup.add(knot);

    const upperMat = new THREE.MeshStandardMaterial({
      color: 0xb3733b,
      metalness: 0.85,
      roughness: 0.28,
      side: THREE.DoubleSide,
    });
    const lowerMat = new THREE.MeshStandardMaterial({
      color: 0x995d2b,
      metalness: 0.85,
      roughness: 0.32,
      side: THREE.DoubleSide,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xab6c36,
      metalness: 0.84,
      roughness: 0.28,
    });

    [-1, 1].forEach((side) => {
      const sideGroup = new THREE.Group();
      sideGroup.scale.set(side, 1, 1);

      const upperLoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.105, 0.021, 8, 24, Math.PI * 1.45),
        upperMat
      );
      upperLoop.position.set(0.125, 0.055, 0);
      upperLoop.rotation.set(0.15, 0.25, -0.35);
      sideGroup.add(upperLoop);

      const lowerLoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.09, 0.019, 8, 24, Math.PI * 1.35),
        lowerMat
      );
      lowerLoop.position.set(0.115, -0.02, 0.02);
      lowerLoop.rotation.set(-0.15, 0.2, -0.75);
      sideGroup.add(lowerLoop);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.3, 0.008), tailMat);
      tail.position.set(0.115, -0.16, 0.025);
      tail.rotation.set(0.1, 0.15, 0.42);
      sideGroup.add(tail);

      bowGroup.add(sideGroup);
    });

    root.add(bowGroup);
  } else if (style === 'finial') {
    const finialGroup = new THREE.Group();
    finialGroup.position.set(0, 0.2, 0);

    const glow = new THREE.PointLight(0xffd86b, 0.8, 2.2, 2);
    finialGroup.add(glow);

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe0b548,
      metalness: 0.92,
      roughness: 0.18,
    });
    const brightGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfae08c,
      metalness: 0.95,
      roughness: 0.14,
    });

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.048, 16), goldMat);
    collar.position.set(0, 0.028, 0);
    finialGroup.add(collar);

    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xe8be54, metalness: 0.92, roughness: 0.18 })
    );
    sphere.position.set(0, 0.135, 0);
    finialGroup.add(sphere);

    const eqRing = new THREE.Mesh(new THREE.TorusGeometry(0.111, 0.009, 10, 28), brightGoldMat);
    eqRing.position.set(0, 0.135, 0);
    eqRing.rotation.set(Math.PI / 2, 0, 0);
    finialGroup.add(eqRing);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.048, 0.15, 16), goldMat);
    neck.position.set(0, 0.3, 0);
    finialGroup.add(neck);

    const upperOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0xecc45a, metalness: 0.93, roughness: 0.16 })
    );
    upperOrb.position.set(0, 0.4, 0);
    finialGroup.add(upperOrb);

    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 0.52, 0);
    const starA = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.082, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfae08c,
        emissive: 0x9c6e12,
        emissiveIntensity: 0.4,
        metalness: 0.95,
        roughness: 0.15,
      })
    );
    const starB = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.07, 0),
      new THREE.MeshStandardMaterial({
        color: 0xe5b847,
        emissive: 0x8a5e0c,
        emissiveIntensity: 0.35,
        metalness: 0.95,
        roughness: 0.15,
      })
    );
    starB.rotation.set(0, 0, Math.PI / 4);
    crownGroup.add(starA, starB);
    finialGroup.add(crownGroup);

    root.add(finialGroup);
  } else if (style === 'embossedStar') {
    const starGroup = new THREE.Group();
    starGroup.position.set(0, 0.38, 0);

    const glow = new THREE.PointLight(0xffda73, 0.85, 2.4, 2);
    starGroup.add(glow);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xf0c752,
      metalness: 0.93,
      roughness: 0.18,
    });
    const scrollMat = new THREE.MeshStandardMaterial({
      color: 0xd9a72e,
      metalness: 0.95,
      roughness: 0.25,
    });

    for (let i = 0; i < 5; i++) {
      const angle = (i * 2 * Math.PI) / 5;
      const armGroup = new THREE.Group();
      armGroup.rotation.set(0, 0, angle);

      const facetL = new THREE.Mesh(
        new THREE.ConeGeometry(0.065, 0.26, 3),
        bodyMat
      );
      facetL.position.set(-0.014, 0.13, 0);
      facetL.rotation.set(0, 0, -0.06);

      const facetR = new THREE.Mesh(
        new THREE.ConeGeometry(0.065, 0.26, 3),
        bodyMat
      );
      facetR.position.set(0.014, 0.13, 0);
      facetR.rotation.set(0, Math.PI, 0.06);

      const centerRidge = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.006, 0.25, 6),
        scrollMat
      );
      centerRidge.position.set(0, 0.125, 0.028);

      const scrollL = new THREE.Mesh(
        new THREE.TorusGeometry(0.022, 0.0042, 6, 16, Math.PI * 1.45),
        scrollMat
      );
      scrollL.position.set(-0.022, 0.085, 0.025);
      scrollL.rotation.set(0, 0, 0.5);

      const scrollR = new THREE.Mesh(
        new THREE.TorusGeometry(0.022, 0.0042, 6, 16, Math.PI * 1.45),
        scrollMat
      );
      scrollR.position.set(0.022, 0.085, 0.025);
      scrollR.rotation.set(0, 0, -2.1);

      armGroup.add(facetL, facetR, centerRidge, scrollL, scrollR);
      starGroup.add(armGroup);
    }

    const centerHub = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 16, 16),
      bodyMat
    );
    centerHub.scale.set(1, 1, 0.72);
    const topLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.016, 0.004, 8, 16),
      scrollMat
    );
    topLoop.position.set(0, 0.268, 0);

    starGroup.add(centerHub, topLoop);
    root.add(starGroup);
  } else if (style === 'bethlehemStar') {
    const bethGroup = new THREE.Group();
    bethGroup.position.set(0, 0.44, 0);

    const glow = new THREE.PointLight(0xfff0cc, 0.9, 2.5, 2);
    bethGroup.add(glow);

    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x9c6c38,
      metalness: 0.88,
      roughness: 0.34,
    });
    const mirrorMat = new THREE.MeshStandardMaterial({
      color: 0xe6f1fa,
      emissive: 0x3b4d63,
      emissiveIntensity: 0.25,
      metalness: 0.98,
      roughness: 0.05,
    });

    const rayConfigs = [
      { angle: 0, len: 0.34, width: 0.052 },
      { angle: Math.PI, len: 0.31, width: 0.05 },
      { angle: Math.PI / 2, len: 0.28, width: 0.048 },
      { angle: -Math.PI / 2, len: 0.28, width: 0.048 },
      { angle: Math.PI / 4, len: 0.19, width: 0.042 },
      { angle: -Math.PI / 4, len: 0.19, width: 0.042 },
      { angle: (3 * Math.PI) / 4, len: 0.19, width: 0.042 },
      { angle: (-3 * Math.PI) / 4, len: 0.19, width: 0.042 },
    ];

    rayConfigs.forEach((rc) => {
      const ray = new THREE.Group();
      ray.rotation.set(0, 0, rc.angle);

      const mirrorCore = new THREE.Mesh(
        new THREE.ConeGeometry(rc.width * 0.82, rc.len * 0.95, 4),
        mirrorMat
      );
      mirrorCore.position.set(0, rc.len * 0.48, 0);
      mirrorCore.scale.set(1, 1, 0.36);

      const spine = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0035, 0.005, rc.len, 6),
        frameMat
      );
      spine.position.set(0, rc.len * 0.5, 0.015);

      const edgeAngle = Math.atan2(rc.width, rc.len);
      const edgeLen = Math.hypot(rc.width, rc.len);
      [-1, 1].forEach((side) => {
        const edge = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0042, 0.0042, edgeLen, 6),
          frameMat
        );
        edge.position.set(side * rc.width * 0.5, rc.len * 0.5, 0);
        edge.rotation.set(0, 0, side * edgeAngle);
        ray.add(edge);
      });

      ray.add(mirrorCore, spine);
      bethGroup.add(ray);
    });

    root.add(bethGroup);
  }

  return root;
}

function createRealisticPineconePrototype() {
  const coneGroup = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x361e0e,
    roughness: 0.94,
  });
  const scaleInnerMat = new THREE.MeshStandardMaterial({
    color: 0x5c361c,
    roughness: 0.86,
  });
  const scaleTipMat = new THREE.MeshStandardMaterial({
    color: 0x8f623e,
    roughness: 0.78,
  });

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.011, 0.032, 6),
    coreMat
  );
  stem.position.set(0, 0.012, 0);
  coneGroup.add(stem);

  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.01, 0.145, 10),
    coreMat
  );
  core.position.set(0, -0.075, 0);
  coneGroup.add(core);

  const scaleGeom = new THREE.BoxGeometry(0.026, 0.032, 0.007);
  const rimGeom = new THREE.BoxGeometry(0.024, 0.008, 0.008);

  const rings = [
    { y: -0.012, r: 0.022, count: 6, flare: 0.35, scaleW: 0.85, scaleL: 0.75, phase: 0.0 },
    { y: -0.03, r: 0.033, count: 8, flare: 0.58, scaleW: 1.0, scaleL: 0.95, phase: 0.39 },
    { y: -0.052, r: 0.041, count: 9, flare: 0.72, scaleW: 1.12, scaleL: 1.08, phase: 0.15 },
    { y: -0.076, r: 0.044, count: 9, flare: 0.76, scaleW: 1.15, scaleL: 1.12, phase: 0.52 },
    { y: -0.1, r: 0.039, count: 8, flare: 0.68, scaleW: 1.05, scaleL: 1.04, phase: 0.22 },
    { y: -0.122, r: 0.031, count: 7, flare: 0.54, scaleW: 0.92, scaleL: 0.92, phase: 0.61 },
    { y: -0.141, r: 0.02, count: 5, flare: 0.36, scaleW: 0.78, scaleL: 0.82, phase: 0.3 },
  ];

  rings.forEach((ring) => {
    for (let i = 0; i < ring.count; i++) {
      const theta = (i / ring.count) * Math.PI * 2 + ring.phase;
      const scalePivot = new THREE.Group();
      scalePivot.position.set(
        Math.cos(theta) * ring.r * 0.62,
        ring.y,
        Math.sin(theta) * ring.r * 0.62
      );
      scalePivot.rotation.set(0, -theta + Math.PI / 2, 0);
      scalePivot.rotateX(ring.flare);

      const blade = new THREE.Mesh(scaleGeom, scaleInnerMat);
      blade.position.set(0, -0.013 * ring.scaleL, 0.008);
      blade.scale.set(ring.scaleW, ring.scaleL, 1);
      blade.castShadow = true;

      const tipRim = new THREE.Mesh(rimGeom, scaleTipMat);
      tipRim.position.set(0, -0.027 * ring.scaleL, 0.0085);
      tipRim.scale.set(ring.scaleW, 1, 1);

      scalePivot.add(blade, tipRim);
      coneGroup.add(scalePivot);
    }
  });

  const bottomTip = new THREE.Mesh(
    new THREE.ConeGeometry(0.015, 0.028, 6),
    scaleTipMat
  );
  bottomTip.position.set(0, -0.156, 0);
  bottomTip.rotation.set(Math.PI, 0, 0);
  coneGroup.add(bottomTip);

  return coneGroup;
}

function buildRealisticChristmasTreeGroup(treeStyle, raycastTargets) {
  const root = new THREE.Group();
  raycastTargets.length = 0;

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.145, 4.15, 14),
    new THREE.MeshStandardMaterial({ color: 0x382010, roughness: 0.94 })
  );
  trunk.position.set(0, 2.08, 0);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  root.add(trunk);

  const standGroup = new THREE.Group();
  standGroup.position.set(0, 0.06, 0);
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.2, 16),
    new THREE.MeshStandardMaterial({ color: 0x1a1f1c, metalness: 0.65, roughness: 0.4 })
  );
  collar.position.set(0, 0.1, 0);
  collar.castShadow = true;
  standGroup.add(collar);

  const legMat = new THREE.MeshStandardMaterial({
    color: 0x181c1a,
    metalness: 0.72,
    roughness: 0.35,
  });
  for (let leg = 0; leg < 4; leg++) {
    const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.045, 0.055), legMat);
    legMesh.position.set(
      Math.cos((leg * Math.PI) / 2) * 0.32,
      0.035,
      Math.sin((leg * Math.PI) / 2) * 0.32
    );
    legMesh.rotation.set(0, -(leg * Math.PI) / 2, 0);
    legMesh.castShadow = true;
    standGroup.add(legMesh);
  }
  root.add(standGroup);

  const coreRadius = treeStyle === 'nordic' ? 0.74 : 1.06;
  const innerCore = new THREE.Mesh(
    new THREE.ConeGeometry(coreRadius, 3.65, 22, 1),
    new THREE.MeshStandardMaterial({
      color: treeStyle === 'spruce' ? 0x1a3635 : 0x092412,
      roughness: 0.95,
    })
  );
  innerCore.position.set(0, 2.34, 0);
  innerCore.castShadow = true;
  innerCore.receiveShadow = true;
  root.add(innerCore);

  const hitShellRadius = treeStyle === 'nordic' ? 1.12 : 1.54;
  const hitShell = new THREE.Mesh(
    new THREE.ConeGeometry(hitShellRadius, 3.85, 24, 1),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitShell.position.set(0, 2.42, 0);
  root.add(hitShell);
  raycastTargets.push(hitShell);

  const sprayTex = createPineSprayTexture(treeStyle);
  const sprayMat = new THREE.MeshStandardMaterial({
    map: sprayTex,
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    roughness: 0.76,
    metalness: 0.03,
  });

  const frondGeom = new THREE.PlaneGeometry(1, 1, 2, 3);
  const posAttr = frondGeom.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i) + 0.5;
    posAttr.setY(i, vy);
    const archZ = -0.14 * vy * vy + 0.06 * (1 - Math.abs(vx * 2));
    posAttr.setZ(i, archZ);
  }
  frondGeom.computeVertexNormals();

  const tiers = treeStyle === 'nordic' ? 19 : 23;
  const transforms = [];
  const pineconeLocations = [];

  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1);
    const y = 0.48 + t * 3.78;
    const outerR = getTreeRadiusAt(treeStyle, t);
    const branchesInTier = Math.max(6, Math.round(17 * (1 - t * 0.52)));

    for (let b = 0; b < branchesInTier; b++) {
      const baseAngle =
        (b / branchesInTier) * Math.PI * 2 + tier * 0.68 + ((b * 7) % 3) * 0.07;
      const boughLen = outerR * (0.9 + ((b * 5 + tier * 3) % 5) * 0.045);
      const boughWidth = boughLen * (treeStyle === 'nordic' ? 0.68 : 0.78);

      const basePitch =
        treeStyle === 'spruce'
          ? 1.48 - t * 0.42
          : treeStyle === 'flocked'
          ? 1.54 - t * 0.38
          : 1.42 - t * 0.45;

      const subSprays = [
        { roll: 0.05, yawOff: 0, pitchOff: 0, scaleL: 1.0, scaleW: 1.0, rOff: 0.06 },
        { roll: 0.62, yawOff: 0.14, pitchOff: 0.06, scaleL: 0.92, scaleW: 0.88, rOff: 0.08 },
        { roll: -0.62, yawOff: -0.14, pitchOff: 0.06, scaleL: 0.92, scaleW: 0.88, rOff: 0.08 },
      ];

      subSprays.forEach((sub, sIdx) => {
        const yaw = baseAngle + sub.yawOff;
        const pitch = basePitch + sub.pitchOff;
        const rStart = 0.04 + sub.rOff * (1 - t * 0.5);

        const dummy = new THREE.Object3D();
        dummy.position.set(
          Math.cos(yaw) * rStart,
          y + (sIdx === 0 ? 0.02 : -0.01),
          Math.sin(yaw) * rStart
        );

        const euler = new THREE.Euler(0, -yaw + Math.PI / 2, 0, 'YXZ');
        dummy.quaternion.setFromEuler(euler);
        dummy.rotateX(pitch);
        dummy.rotateY(sub.roll);

        dummy.scale.set(boughWidth * sub.scaleW, boughLen * sub.scaleL, 1);
        dummy.updateMatrix();

        const shade = 0.86 + ((tier * 3 + b * 7 + sIdx * 5) % 9) * 0.032;
        const tint = new THREE.Color(shade, shade * 1.02, shade);
        transforms.push({ matrix: dummy.matrix.clone(), color: tint });
      });

      if (treeStyle === 'pinecone' && tier >= 2 && tier <= 18 && (b + tier) % 2 === 0) {
        const coneDist = boughLen * 0.84;
        const dropY = Math.cos(basePitch) * coneDist * 0.32;
        pineconeLocations.push({
          pos: [
            Math.cos(baseAngle) * coneDist,
            y - dropY - 0.01,
            Math.sin(baseAngle) * coneDist,
          ],
          rot: [
            0.06 * Math.sin(tier * 1.7 + b),
            -baseAngle,
            0.06 * Math.cos(tier + b * 2.1),
          ],
          scale: 1.08 + (b % 3) * 0.16,
        });
      }
    }
  }

  for (let c = 0; c < 8; c++) {
    const yaw = (c / 8) * Math.PI * 2;
    const dummy = new THREE.Object3D();
    dummy.position.set(0, 4.18, 0);
    dummy.quaternion.setFromEuler(new THREE.Euler(0, -yaw, 0, 'YXZ'));
    dummy.rotateX(0.24);
    dummy.scale.set(0.24, 0.38, 1);
    dummy.updateMatrix();
    transforms.push({ matrix: dummy.matrix.clone(), color: new THREE.Color(1, 1, 1) });
  }

  const instancedSprays = new THREE.InstancedMesh(
    frondGeom,
    sprayMat,
    transforms.length
  );
  transforms.forEach((item, idx) => {
    instancedSprays.setMatrixAt(idx, item.matrix);
    instancedSprays.setColorAt(idx, item.color);
  });
  instancedSprays.instanceMatrix.needsUpdate = true;
  if (instancedSprays.instanceColor) instancedSprays.instanceColor.needsUpdate = true;
  instancedSprays.castShadow = true;
  instancedSprays.receiveShadow = true;
  root.add(instancedSprays);

  if (pineconeLocations.length > 0) {
    const pineconeProto = createRealisticPineconePrototype();
    pineconeLocations.forEach((pc) => {
      const cg = pineconeProto.clone();
      cg.position.set(...pc.pos);
      cg.rotation.set(...pc.rot);
      cg.scale.setScalar(pc.scale);
      root.add(cg);
    });
  }

  return root;
}

function buildStringLightsGroup(treeStyle, lightColor, lightsEnabled, glowTex) {
  const group = new THREE.Group();
  const bulbRecords = [];

  if (!lightsEnabled) {
    return { group, bulbRecords };
  }

  const palettes = {
    white: [0xfff9eb, 0xfff2d1, 0xffffff],
    yellow: [0xffbe3b, 0xffa619, 0xffd86b],
    multicolor: [0xff2a4b, 0x22d46b, 0x2e8bff, 0xffbe3b, 0xd946ef],
  };
  const colors = palettes[lightColor] || palettes.yellow;

  const wireMat = new THREE.MeshStandardMaterial({
    color: 0x0d2614,
    roughness: 0.85,
  });

  const bulbGeom = new THREE.SphereGeometry(0.019, 8, 8);
  const socketGeom = new THREE.CylinderGeometry(0.008, 0.011, 0.022, 6);

  const strands = [
    { turns: 6.5, phase: 0, count: 85, depthFactor: 0.94 },
    { turns: 5.5, phase: Math.PI, count: 65, depthFactor: 0.84 },
  ];

  strands.forEach((strand, sIdx) => {
    const curvePts = [];
    for (let i = 0; i <= strand.count; i++) {
      const t = 0.04 + (i / strand.count) * 0.89;
      const angle = t * Math.PI * 2 * strand.turns + strand.phase;
      const waveR = 1 + 0.07 * Math.sin(i * 1.45 + sIdx);
      const r = getTreeRadiusAt(treeStyle, t) * strand.depthFactor * waveR;
      const y = 0.5 + t * 3.74 + Math.sin(i * 1.1) * 0.035;
      curvePts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }

    const curve = new THREE.CatmullRomCurve3(curvePts);
    const wireTube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, strand.count * 2, 0.0045, 5, false),
      wireMat
    );
    group.add(wireTube);

    for (let i = 0; i < strand.count; i++) {
      const u = i / strand.count;
      const pt = curve.getPointAt(u);
      const hex = colors[(i + sIdx * 2) % colors.length];

      const bulbHolder = new THREE.Group();
      bulbHolder.position.copy(pt);
      bulbHolder.rotation.set(
        Math.sin(i * 1.7) * 0.4,
        i * 0.9,
        Math.cos(i * 2.1) * 0.4
      );

      const socket = new THREE.Mesh(socketGeom, wireMat);
      socket.position.set(0, 0.012, 0);

      const filamentMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: hex,
        emissiveIntensity: 3.0,
        roughness: 0.15,
        toneMapped: false,
      });
      const filament = new THREE.Mesh(bulbGeom, filamentMat);
      filament.scale.set(0.85, 1.3, 0.85);
      filament.position.set(0, -0.008, 0);

      const baseSpriteScale = 0.24 + (i % 3) * 0.04;
      const spriteMat = new THREE.SpriteMaterial({
        map: glowTex,
        color: hex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(0, -0.008, 0);
      sprite.scale.setScalar(baseSpriteScale);

      bulbHolder.add(socket, filament, sprite);
      group.add(bulbHolder);

      bulbRecords.push({
        filament,
        sprite,
        baseSpriteScale,
        speed: 2.2 + ((i * 7 + sIdx * 3) % 11) * 0.32,
        phase: i * 1.37 + sIdx * 2.1,
      });
    }
  });

  const treeGlow = new THREE.PointLight(
    lightColor === 'white' ? 0xfff4db : 0xffbe55,
    1.35,
    4.8,
    2
  );
  treeGlow.position.set(0, 2.2, 0.4);
  group.add(treeGlow);

  return { group, bulbRecords };
}

function buildOrnamentMesh(orn) {
  const root = new THREE.Group();
  root.position.set(...orn.position);
  const scale = orn.scale || 1;
  root.scale.setScalar(scale);
  root.userData.ornamentId = orn.id;
  root.userData.baseScale = scale;

  const markInteractive = (obj) => {
    obj.userData.ornamentId = orn.id;
  };

  if (orn.type === 'berry') {
    if (orn.normal) {
      const dir = new THREE.Vector3(...orn.normal).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir
      );
      root.quaternion.copy(quat);
    }

    const stemMat = new THREE.MeshStandardMaterial({
      color: 0x2a4a24,
      roughness: 0.85,
    });
    const berryMat = new THREE.MeshPhysicalMaterial({
      color: 0xc91428,
      emissive: 0x260206,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });

    const mainTwig = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.008, 0.18, 6),
      stemMat
    );
    mainTwig.position.set(0, 0.03, 0);
    markInteractive(mainTwig);
    root.add(mainTwig);

    const berryOffsets = [
      [0, 0.12, 0, 0.024],
      [-0.032, 0.09, 0.022, 0.022],
      [0.034, 0.085, -0.018, 0.022],
      [-0.022, 0.055, -0.028, 0.02],
      [0.026, 0.05, 0.026, 0.021],
      [0.0, 0.095, -0.032, 0.019],
    ];

    berryOffsets.forEach(([bx, by, bz, br]) => {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(br, 12, 12), berryMat);
      berry.position.set(bx, by, bz);
      berry.castShadow = true;
      markInteractive(berry);
      root.add(berry);
    });

    return root;
  }

  const capMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.9,
    roughness: 0.22,
  });

  const ribbonCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0022, 0.0022, 0.14, 6),
    new THREE.MeshStandardMaterial({ color: 0xc9a236, roughness: 0.6 })
  );
  ribbonCord.position.set(0, 0.145, -0.015);
  ribbonCord.rotation.set(0.22, 0, 0);
  markInteractive(ribbonCord);

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.023, 0.024, 14),
    capMat
  );
  cap.position.set(0, 0.068, 0);
  markInteractive(cap);

  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.012, 0.003, 6, 14),
    capMat
  );
  hook.position.set(0, 0.086, 0);
  markInteractive(hook);

  let ballMat;
  if (orn.type === 'velvet') {
    ballMat = new THREE.MeshPhysicalMaterial({
      color: 0x8f1126,
      roughness: 0.88,
      metalness: 0.04,
      sheen: 0.85,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color(0xe04862),
    });
  } else if (orn.type === 'green') {
    ballMat = new THREE.MeshPhysicalMaterial({
      color: 0x135e33,
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.75,
      clearcoatRoughness: 0.18,
    });
  } else {
    ballMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9ad3c,
      roughness: 0.18,
      metalness: 0.9,
      clearcoat: 0.6,
      clearcoatRoughness: 0.15,
    });
  }

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.068, 24, 24), ballMat);
  sphere.castShadow = true;
  markInteractive(sphere);

  root.add(ribbonCord, cap, hook, sphere);
  return root;
}

// ============================================================================
// 7. GIFT PLACEMENT ARRANGEMENTS
// ============================================================================

function createSingleWrappedGift({
  position,
  rotation = [0, 0, 0],
  size = [0.42, 0.36, 0.42],
  boxColor = 0x911529,
  ribbonColor = 0xe3ba4b,
  ribbonMetal = 0.82,
  isCylinder = false,
  isGiftBag = false,
}) {
  const giftGroup = new THREE.Group();
  giftGroup.position.set(...position);
  giftGroup.rotation.set(...rotation);

  const [w, h, d] = size;
  const boxMat = new THREE.MeshStandardMaterial({
    color: boxColor,
    roughness: 0.65,
    metalness: 0.12,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    metalness: ribbonMetal,
    roughness: 0.28,
  });

  if (isGiftBag) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    bag.castShadow = true;
    bag.receiveShadow = true;
    giftGroup.add(bag);

    const tissueMat = new THREE.MeshStandardMaterial({
      color: ribbonColor,
      roughness: 0.85,
    });
    const t1 = new THREE.Mesh(new THREE.ConeGeometry(w * 0.38, 0.14, 7), tissueMat);
    t1.position.set(-w * 0.12, h / 2 + 0.04, 0);
    t1.rotation.set(0.1, 0.3, 0.25);
    const t2 = new THREE.Mesh(new THREE.ConeGeometry(w * 0.35, 0.13, 7), tissueMat);
    t2.position.set(w * 0.12, h / 2 + 0.04, 0.02);
    t2.rotation.set(-0.1, -0.2, -0.22);
    giftGroup.add(t1, t2);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(w * 0.22, 0.01, 6, 16, Math.PI), ribMat);
    handle.position.set(0, h / 2, d * 0.42);
    giftGroup.add(handle);
    return giftGroup;
  }

  if (isCylinder) {
    const r = w * 0.5;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 24), boxMat);
    body.castShadow = true;
    body.receiveShadow = true;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.018, r + 0.018, 0.045, 24), boxMat);
    lid.position.set(0, h / 2 + 0.012, 0);
    lid.castShadow = true;

    const band1 = new THREE.Mesh(new THREE.BoxGeometry(r * 2 + 0.04, h + 0.03, 0.045), ribMat);
    const band2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, h + 0.03, r * 2 + 0.04), ribMat);
    giftGroup.add(body, lid, band1, band2);
  } else {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    body.castShadow = true;
    body.receiveShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.028, 0.042, d + 0.028), boxMat);
    lid.position.set(0, h / 2 + 0.014, 0);
    lid.castShadow = true;

    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.034, h + 0.036, 0.048), ribMat);
    rib1.position.set(0, 0.008, 0);
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.048, h + 0.036, d + 0.034), ribMat);
    rib2.position.set(0, 0.008, 0);
    giftGroup.add(body, lid, rib1, rib2);
  }

  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, h / 2 + 0.045, 0);
  const bow1 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 16), ribMat);
  bow1.position.set(-0.04, 0.018, 0);
  bow1.rotation.set(0.2, 0.3, 0.45);
  const bow2 = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.011, 8, 16), ribMat);
  bow2.position.set(0.04, 0.018, 0);
  bow2.rotation.set(0.2, -0.3, -0.45);
  bowGroup.add(bow1, bow2);
  giftGroup.add(bowGroup);

  return giftGroup;
}

function buildGiftsAndSkirtGroup(giftLayout, environmentMode) {
  const root = new THREE.Group();

  if (environmentMode === 'indoor') {
    const skirtGroup = new THREE.Group();
    skirtGroup.position.set(0, 0.015, 0);

    const baseSkirt = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 48),
      new THREE.MeshStandardMaterial({ color: 0x7d1726, roughness: 0.92 })
    );
    baseSkirt.rotation.set(-Math.PI / 2, 0, 0);
    baseSkirt.receiveShadow = true;
    skirtGroup.add(baseSkirt);

    const greenBorder = new THREE.Mesh(
      new THREE.RingGeometry(1.54, 1.75, 48),
      new THREE.MeshStandardMaterial({ color: 0x184d2e, roughness: 0.9 })
    );
    greenBorder.position.set(0, 0.004, 0);
    greenBorder.rotation.set(-Math.PI / 2, 0, 0);
    greenBorder.receiveShadow = true;
    skirtGroup.add(greenBorder);

    const goldTrim = new THREE.Mesh(
      new THREE.RingGeometry(1.51, 1.54, 48),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.7, roughness: 0.3 })
    );
    goldTrim.position.set(0, 0.006, 0);
    goldTrim.rotation.set(-Math.PI / 2, 0, 0);
    skirtGroup.add(goldTrim);

    root.add(skirtGroup);
  } else {
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 2.1, 0.22, 36),
      new THREE.MeshStandardMaterial({ color: 0xedf4fa, roughness: 0.85 })
    );
    mound.position.set(0, -0.05, 0);
    mound.receiveShadow = true;
    root.add(mound);
  }

  const layouts = {
    cluster: [
      { position: [0.88, 0.21, 0.68], rotation: [0, 0.38, 0], size: [0.48, 0.42, 0.46], boxColor: 0x911529, ribbonColor: 0xe3ba4b, ribbonMetal: 0.85 },
      { position: [1.18, 0.16, 0.24], rotation: [0, -0.22, 0], size: [0.38, 0.32, 0.38], boxColor: 0x164a2d, ribbonColor: 0xf5ebd8, ribbonMetal: 0.1 },
      { position: [0.54, 0.14, 1.04], rotation: [0, 0.65, 0], size: [0.34, 0.28, 0.32], boxColor: 0xd4ab48, ribbonColor: 0x781122, ribbonMetal: 0.15 },
      { position: [0.88, 0.51, 0.68], rotation: [0, 0.72, 0], size: [0.28, 0.18, 0.28], boxColor: 0xf2e7d5, ribbonColor: 0x911529, ribbonMetal: 0.2 },
    ],
    crescent: [
      { position: [-1.12, 0.19, 0.42], rotation: [0, -0.62, 0], size: [0.46, 0.38, 0.4], boxColor: 0x164a2d, ribbonColor: 0xf5ebd8, ribbonMetal: 0.1 },
      { position: [-0.66, 0.15, 0.96], rotation: [0, -0.28, 0], size: [0.42, 0.3, 0.36], boxColor: 0x911529, ribbonColor: 0xe3ba4b, ribbonMetal: 0.85 },
      { position: [-0.08, 0.18, 1.18], rotation: [0, 0.15, 0], size: [0.38, 0.36, 0.38], boxColor: 0xd4ab48, ribbonColor: 0x781122, ribbonMetal: 0.15, isCylinder: true },
      { position: [0.48, 0.14, 1.06], rotation: [0, 0.45, 0], size: [0.44, 0.28, 0.34], boxColor: 0xf2e7d5, ribbonColor: 0x164a2d, ribbonMetal: 0.15 },
      { position: [0.96, 0.21, 0.68], rotation: [0, 0.32, 0], size: [0.46, 0.42, 0.44], boxColor: 0x911529, ribbonColor: 0xe3ba4b, ribbonMetal: 0.85 },
      { position: [1.22, 0.15, 0.12], rotation: [0, -0.35, 0], size: [0.34, 0.3, 0.34], boxColor: 0x164a2d, ribbonColor: 0xe3ba4b, ribbonMetal: 0.85 },
      { position: [0.96, 0.5, 0.68], rotation: [0, -0.15, 0], size: [0.26, 0.16, 0.26], boxColor: 0xd4ab48, ribbonColor: 0x911529, ribbonMetal: 0.2 },
    ],
    abundant: [
      { position: [-1.18, 0.22, 0.25], rotation: [0, -0.52, 0], size: [0.52, 0.44, 0.46], boxColor: 0x911529, ribbonColor: 0xe3ba4b, ribbonMetal: 0.85 },
      { position: [-1.16, 0.54, 0.25], rotation: [0, -0.18, 0], size: [0.32, 0.2, 0.32], boxColor: 0xf2e7d5, ribbonColor: 0x164a2d, ribbonMetal: 0.15 },
      { position: [-0.82, 0.18, 0.86], rotation: [0, -0.34, 0], size: [0.48, 0.36, 0.42], boxColor: 0x164a2d, ribbonColor: 0xf5ebd8, ribbonMetal: 0.1 },
      { position: [-0.82, 0.45, 0.86], rotation: [0, 0.22, 0], size: [0.28, 0.18, 0.28], boxColor: 0xd4ab48, ribbonColor: 0x781122, ribbonMetal: 0.15, isCylinder: true },
      { position: [-0.24, 0.15, 1.24], rotation: [0, 0.12, 0], size: [0.46, 0.3, 0.38], boxColor: 0xd4ab48, ribbonColor: 0x911529, ribbonMetal: 0.2 },
      { position: [0.32, 0.22, 1.18], rotation: [0, 0.28, 0], size: [0.34, 0.44, 0.24], boxColor: 0xf5ebd8, ribbonColor: 0x911529, isGiftBag: true },
      { position: [0.68, 0.2, 1.02], rotation: [0, 0.46, 0], size: [0.3, 0.4, 0.22], boxColor: 0x164a2d, ribbonColor: 0xe3ba4b, isGiftBag: true },
      { position: [1.04, 0.22, 0.64], rotation: [0, 0.35, 0], size: [0.52, 0.44, 0.48], boxColor: 0x911529, ribbonColor: 0xe3ba4b, ribbonMetal: 0.85 },
      { position: [1.04, 0.54, 0.64], rotation: [0, 0.75, 0], size: [0.34, 0.2, 0.34], boxColor: 0x164a2d, ribbonColor: 0xf5ebd8, ribbonMetal: 0.1 },
      { position: [1.04, 0.72, 0.64], rotation: [0, 0.1, 0], size: [0.22, 0.16, 0.22], boxColor: 0xd4ab48, ribbonColor: 0x781122, ribbonMetal: 0.2 },
      { position: [1.26, 0.16, 0.04], rotation: [0, -0.25, 0], size: [0.4, 0.32, 0.38], boxColor: 0xf2e7d5, ribbonColor: 0x911529, ribbonMetal: 0.2 },
    ],
  };

  const activeItems = layouts[giftLayout] || layouts.crescent;
  activeItems.forEach((item) => {
    root.add(createSingleWrappedGift(item));
  });

  return root;
}

// ============================================================================
// 8. SNOWMAN, FALLING SNOW, AND RICH INDOOR / OUTDOOR ENVIRONMENTS
// ============================================================================

function buildSnowmanGroup(position, rotation, scale) {
  const root = new THREE.Group();
  root.position.set(...position);
  root.rotation.set(...rotation);
  root.scale.setScalar(scale);

  const snowMat1 = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.82 });
  const snowMat2 = new THREE.MeshStandardMaterial({ color: 0xf5f9fd, roughness: 0.82 });
  const snowMat3 = new THREE.MeshStandardMaterial({ color: 0xf8fbff, roughness: 0.8 });
  const coalMat = new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.55 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xa3162b, roughness: 0.88 });
  const twigMat = new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.9 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x1c1d21, roughness: 0.75 });

  const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 24), snowMat1);
  s1.position.set(0, 0.42, 0);
  s1.castShadow = true;
  s1.receiveShadow = true;

  const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.33, 24, 24), snowMat2);
  s2.position.set(0, 1.02, 0);
  s2.castShadow = true;
  s2.receiveShadow = true;

  const s3 = new THREE.Mesh(new THREE.SphereGeometry(0.23, 24, 24), snowMat3);
  s3.position.set(0, 1.48, 0);
  s3.castShadow = true;
  s3.receiveShadow = true;

  root.add(s1, s2, s3);

  [1.14, 1.02, 0.9].forEach((by) => {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), coalMat);
    btn.position.set(0, by, 0.32);
    root.add(btn);
  });

  [-0.075, 0.075].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), coalMat);
    eye.position.set(ex, 1.53, 0.21);
    root.add(eye);
  });

  const carrot = new THREE.Mesh(
    new THREE.ConeGeometry(0.032, 0.16, 12),
    new THREE.MeshStandardMaterial({ color: 0xeb6b1c, roughness: 0.65 })
  );
  carrot.position.set(0, 1.47, 0.28);
  carrot.rotation.set(Math.PI / 2, 0, 0);
  root.add(carrot);

  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.048, 10, 24), scarfMat);
  scarfRing.position.set(0, 1.28, 0);
  scarfRing.rotation.set(Math.PI / 2 + 0.08, 0, 0);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.34, 0.035), scarfMat);
  scarfTail.position.set(0.14, 1.12, 0.22);
  scarfTail.rotation.set(0.15, 0.1, -0.18);
  root.add(scarfRing, scarfTail);

  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.46, 6), twigMat);
  armL.position.set(-0.44, 1.1, 0.05);
  armL.rotation.set(0, 0, 0.65);
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.46, 6), twigMat);
  armR.position.set(0.44, 1.1, 0.05);
  armR.rotation.set(0, 0, -0.65);
  root.add(armL, armR);

  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 1.68, 0);
  hatGroup.rotation.set(0.05, 0, -0.06);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.025, 24), hatMat);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.26, 24), hatMat);
  crown.position.set(0, 0.14, 0);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.183, 0.183, 0.04, 24),
    new THREE.MeshStandardMaterial({ color: 0x9e192d, roughness: 0.7 })
  );
  band.position.set(0, 0.035, 0);
  hatGroup.add(brim, crown, band);
  root.add(hatGroup);

  return root;
}

function createSnowSystem(count, bounds) {
  const geom = new THREE.SphereGeometry(1, 6, 6);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
  });
  const instanced = new THREE.InstancedMesh(geom, mat, count);

  const flakes = [];
  for (let i = 0; i < count; i++) {
    flakes.push({
      x: (Math.random() - 0.5) * bounds.x,
      y: Math.random() * bounds.y,
      z: (Math.random() - 0.5) * bounds.z + (bounds.offsetZ || 0),
      speed: 0.65 + Math.random() * 0.95,
      swaySpeed: 0.6 + Math.random() * 1.2,
      swayAmp: 0.18 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
      scale: 0.018 + Math.random() * 0.022,
    });
  }

  const dummy = new THREE.Object3D();

  return {
    mesh: instanced,
    update(time) {
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        const y = bounds.y - (((bounds.y - f.y) + time * f.speed) % bounds.y);
        const x = f.x + Math.sin(time * f.swaySpeed + f.phase) * f.swayAmp;
        const z = f.z + Math.cos(time * f.swaySpeed * 0.8 + f.phase) * f.swayAmp;
        dummy.position.set(x, y, z);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);
      }
      instanced.instanceMatrix.needsUpdate = true;
    },
  };
}

function buildEnvironmentGroup(mode, scene) {
  const root = new THREE.Group();
  let hearthLight = null;
  let fireFlames = [];

  if (mode === 'indoor') {
    scene.background = new THREE.Color(0x16263b);
    scene.fog = null;

    const amb = new THREE.AmbientLight(0xffe2bf, 0.56);
    const dir = new THREE.DirectionalLight(0xffe7c7, 1.15);
    dir.position.set(4.5, 6.5, 5.2);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);

    hearthLight = new THREE.PointLight(0xff8c2b, 3.4, 9.5, 1.8);
    hearthLight.position.set(-4.3, 1.1, -0.6);

    const lampLight = new THREE.PointLight(0xffcf87, 1.8, 7.5, 2);
    lampLight.position.set(4.42, 2.3, 0.28);

    const moonlight = new THREE.PointLight(0x9ec5eb, 2.2, 10, 2);
    moonlight.position.set(0, 3.4, -5.2);

    root.add(amb, dir, hearthLight, lampLight, moonlight);

    const woodTex = createWoodPlankTexture();
    const woodBump = createWoodBumpTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshStandardMaterial({
        map: woodTex,
        bumpMap: woodBump,
        bumpScale: 0.018,
        roughness: 0.46,
        metalness: 0.1,
      })
    );
    floor.rotation.set(-Math.PI / 2, 0, 0);
    floor.receiveShadow = true;
    root.add(floor);

    const rugGroup = new THREE.Group();
    rugGroup.position.set(0, 0.006, 0.25);
    const rugOuter = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 5.6),
      new THREE.MeshStandardMaterial({ color: 0x5c1824, roughness: 0.94 })
    );
    rugOuter.rotation.set(-Math.PI / 2, 0, 0);
    rugOuter.receiveShadow = true;

    const rugInner = new THREE.Mesh(
      new THREE.PlaneGeometry(5.85, 5.05),
      new THREE.MeshStandardMaterial({ color: 0x7d6248, roughness: 0.95 })
    );
    rugInner.position.set(0, 0.002, 0);
    rugInner.rotation.set(-Math.PI / 2, 0, 0);
    rugInner.receiveShadow = true;
    rugGroup.add(rugOuter, rugInner);
    root.add(rugGroup);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xdfd0b8, roughness: 0.86 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.58 });

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.4, 0.25), wallMat);
    leftWall.position.set(-4.5, 3.2, -3.6);
    leftWall.receiveShadow = true;

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 6.4, 0.25), wallMat);
    rightWall.position.set(4.5, 3.2, -3.6);
    rightWall.receiveShadow = true;

    const headerWall = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.8, 0.25), wallMat);
    headerWall.position.set(0, 5.5, -3.6);
    headerWall.receiveShadow = true;

    const sillWall = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.85, 0.25), wallMat);
    sillWall.position.set(0, 0.425, -3.6);
    sillWall.receiveShadow = true;

    const sideWallMat = new THREE.MeshStandardMaterial({ color: 0xd6c4a9, roughness: 0.88 });
    const sideL = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.4), sideWallMat);
    sideL.position.set(-6.8, 3.2, 1.8);
    sideL.rotation.set(0, Math.PI / 2, 0);
    sideL.receiveShadow = true;

    const sideR = new THREE.Mesh(new THREE.PlaneGeometry(12, 6.4), sideWallMat);
    sideR.position.set(6.8, 3.2, 1.8);
    sideR.rotation.set(0, -Math.PI / 2, 0);
    sideR.receiveShadow = true;

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.4), wallMat);
    backWall.position.set(0, 3.2, 7.6);
    backWall.rotation.set(0, Math.PI, 0);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 12),
      new THREE.MeshStandardMaterial({ color: 0xf2eadc, roughness: 0.9 })
    );
    ceiling.position.set(0, 6.35, 2.0);
    ceiling.rotation.set(Math.PI / 2, 0, 0);

    const baseboardBack = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.24, 0.08), trimMat);
    baseboardBack.position.set(0, 0.12, -3.45);
    const chairRailBack = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.1, 0.08), trimMat);
    chairRailBack.position.set(0, 1.15, -3.45);
    const crownBack = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.22, 0.14), trimMat);
    crownBack.position.set(0, 6.25, -3.44);

    root.add(
      leftWall,
      rightWall,
      headerWall,
      sillWall,
      sideL,
      sideR,
      backWall,
      ceiling,
      baseboardBack,
      chairRailBack,
      crownBack
    );

    const winGroup = new THREE.Group();
    winGroup.position.set(0, 2.72, -3.55);

    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.75, 0.22), trimMat);
    fLeft.position.set(-1.92, 0, 0);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.75, 0.22), trimMat);
    fRight.position.set(1.92, 0, 0);
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 0.24), trimMat);
    fTop.position.set(0, 1.86, 0);
    const fBot = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.16, 0.28), trimMat);
    fBot.position.set(0, -1.86, 0);
    const centerBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.65, 0.16), trimMat);
    winGroup.add(fLeft, fRight, fTop, fBot, centerBar);

    [-0.96, 0.96].forEach((mx) => {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 3.65, 0.1), trimMat);
      vBar.position.set(mx, 0, 0);
      winGroup.add(vBar);
    });
    [-0.92, 0, 0.92].forEach((my) => {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.045, 0.1), trimMat);
      hBar.position.set(0, my, 0);
      winGroup.add(hBar);
    });

    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(3.75, 3.65),
      new THREE.MeshPhysicalMaterial({
        color: 0xd9ecff,
        transparent: true,
        opacity: 0.15,
        roughness: 0.1,
        metalness: 0.1,
      })
    );
    glass.position.set(0, 0, -0.02);
    winGroup.add(glass);

    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.024, 0.024, 4.7, 12),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.25 })
    );
    rod.position.set(0, 2.06, 0.16);
    rod.rotation.set(0, 0, Math.PI / 2);
    winGroup.add(rod);

    const curtainMat = new THREE.MeshStandardMaterial({ color: 0x6e1726, roughness: 0.88 });
    [-2.08, 2.08].forEach((cx) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.54, 4.45, 0.14), curtainMat);
      panel.position.set(cx, -0.22, 0.14);
      panel.castShadow = true;
      winGroup.add(panel);
    });
    root.add(winGroup);

    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(-4.25, 0, -3.22);

    const shelfWoodMat = new THREE.MeshStandardMaterial({
      color: 0x422411,
      roughness: 0.58,
    });
    const shelfBackMat = new THREE.MeshStandardMaterial({
      color: 0x2b160a,
      roughness: 0.85,
    });

    const shelfSideL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 4.52, 0.5), shelfWoodMat);
    shelfSideL.position.set(-1.54, 2.26, 0);
    shelfSideL.castShadow = true;

    const shelfSideR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 4.52, 0.5), shelfWoodMat);
    shelfSideR.position.set(1.54, 2.26, 0);
    shelfSideR.castShadow = true;

    const centerDivider = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.48, 0.46), shelfWoodMat);
    centerDivider.position.set(0, 2.26, 0);
    centerDivider.castShadow = true;

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(3.28, 0.13, 0.56), shelfWoodMat);
    topCap.position.set(0, 4.56, 0.02);
    topCap.castShadow = true;

    const backBoard = new THREE.Mesh(new THREE.BoxGeometry(3.08, 4.48, 0.04), shelfBackMat);
    backBoard.position.set(0, 2.26, -0.22);
    backBoard.receiveShadow = true;

    shelfGroup.add(shelfSideL, shelfSideR, centerDivider, topCap, backBoard);

    const shelfLevels = [0.1, 0.82, 1.54, 2.26, 2.98, 3.7];
    shelfLevels.forEach((sy) => {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(3.08, 0.068, 0.48), shelfWoodMat);
      plank.position.set(0, sy, 0);
      plank.castShadow = true;
      plank.receiveShadow = true;
      shelfGroup.add(plank);
    });

    const bookColors = [0x8f162a, 0x184d2e, 0xd4af37, 0x1d3557, 0x7a3e1d, 0x5c1824];
    shelfLevels.forEach((sy, rowIdx) => {
      const shelfTopY = sy + 0.034;

      let curXLeft = -1.44;
      const leftCount = rowIdx === 5 ? 9 : 13;
      for (let b = 0; b < leftCount; b++) {
        const bw = 0.084 + ((b + rowIdx) % 3) * 0.016;
        const bh = 0.42 + ((b * 5 + rowIdx * 3) % 4) * 0.045;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, 0.34),
          new THREE.MeshStandardMaterial({
            color: bookColors[(b + rowIdx * 2) % bookColors.length],
            roughness: 0.78,
          })
        );
        book.position.set(curXLeft + bw * 0.5, shelfTopY + bh * 0.5, 0.02);
        book.castShadow = true;
        shelfGroup.add(book);
        curXLeft += bw + 0.015;
      }

      let curXRight = 0.08;
      const rightCount = rowIdx === 5 ? 8 : 13;
      for (let b = 0; b < rightCount; b++) {
        const bw = 0.082 + ((b + rowIdx + 1) % 3) * 0.016;
        const bh = 0.41 + ((b * 3 + rowIdx * 5) % 4) * 0.045;
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(bw, bh, 0.34),
          new THREE.MeshStandardMaterial({
            color: bookColors[(b + rowIdx * 3 + 1) % bookColors.length],
            roughness: 0.78,
          })
        );
        book.position.set(curXRight + bw * 0.5, shelfTopY + bh * 0.5, 0.02);
        book.castShadow = true;
        shelfGroup.add(book);
        curXRight += bw + 0.015;
      }
    });

    const decorOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.25 })
    );
    decorOrb.position.set(1.18, 3.89, 0.02);
    shelfGroup.add(decorOrb);

    root.add(shelfGroup);

    const brickTex = createBrickTexture();
    const brickMat = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.88 });
    const fpGroup = new THREE.Group();
    fpGroup.position.set(-5.85, 0, -0.6);
    fpGroup.rotation.set(0, Math.PI / 2, 0);

    const chimneyBreast = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.3, 0.72), brickMat);
    chimneyBreast.position.set(0, 3.15, 0);
    chimneyBreast.castShadow = true;
    chimneyBreast.receiveShadow = true;
    fpGroup.add(chimneyBreast);

    const hearthSlab = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 0.16, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x45413e, roughness: 0.75 })
    );
    hearthSlab.position.set(0, 0.08, 0.22);
    hearthSlab.receiveShadow = true;
    fpGroup.add(hearthSlab);

    const firebox = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 1.05, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x14100e, roughness: 0.95 })
    );
    firebox.position.set(0, 0.68, 0.28);
    fpGroup.add(firebox);

    const logMat = new THREE.MeshStandardMaterial({
      color: 0x2b170b,
      emissive: 0x7a2404,
      emissiveIntensity: 0.55,
      roughness: 0.9,
    });
    const log1 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.72, 8), logMat);
    log1.position.set(0, 0.32, 0.36);
    log1.rotation.set(0, 0.2, Math.PI / 2);
    const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.64, 8), logMat);
    log2.position.set(0.04, 0.42, 0.36);
    log2.rotation.set(0.15, -0.3, Math.PI / 2 + 0.18);
    fpGroup.add(log1, log2);

    const flameSpecs = [
      { x: -0.14, y: 0.54, s: 0.16, color: 0xff7b1c },
      { x: 0.02, y: 0.6, s: 0.21, color: 0xffaa2b },
      { x: 0.16, y: 0.52, s: 0.15, color: 0xff6214 },
    ];
    flameSpecs.forEach((fl) => {
      const flameMesh = new THREE.Mesh(
        new THREE.ConeGeometry(fl.s * 0.55, fl.s * 1.6, 8),
        new THREE.MeshBasicMaterial({ color: fl.color })
      );
      flameMesh.position.set(fl.x, fl.y, 0.37);
      fpGroup.add(flameMesh);
      fireFlames.push(flameMesh);
    });

    const mantel = new THREE.Mesh(
      new THREE.BoxGeometry(2.68, 0.16, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x4a2914, roughness: 0.55 })
    );
    mantel.position.set(0, 1.52, 0.14);
    mantel.castShadow = true;
    fpGroup.add(mantel);

    const mantelGarland = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 2.52, 12),
      new THREE.MeshStandardMaterial({ color: 0x184a28, roughness: 0.85 })
    );
    mantelGarland.position.set(0, 1.64, 0.46);
    mantelGarland.rotation.set(0, 0, Math.PI / 2);
    fpGroup.add(mantelGarland);

    const stockingColors = [0x99172c, 0x1a5432, 0xf0e5d1];
    [-0.65, 0, 0.65].forEach((sx, idx) => {
      const stGroup = new THREE.Group();
      stGroup.position.set(sx, 1.32, 0.54);
      const cuff = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.08, 0.06),
        new THREE.MeshStandardMaterial({ color: 0xf5ede0, roughness: 0.9 })
      );
      cuff.position.set(0, 0.08, 0);
      const leg = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.26, 0.05),
        new THREE.MeshStandardMaterial({ color: stockingColors[idx], roughness: 0.88 })
      );
      leg.position.set(0, -0.07, 0);
      const foot = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.11, 0.05),
        new THREE.MeshStandardMaterial({ color: stockingColors[idx], roughness: 0.88 })
      );
      foot.position.set(0.04, -0.18, 0);
      stGroup.add(cuff, leg, foot);
      fpGroup.add(stGroup);
    });

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 1.15, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xc99e3e, metalness: 0.8, roughness: 0.28 })
    );
    frame.position.set(0, 2.75, 0.38);
    const canvasArt = new THREE.Mesh(
      new THREE.PlaneGeometry(1.36, 0.96),
      new THREE.MeshStandardMaterial({ color: 0x2b4559, roughness: 0.6 })
    );
    canvasArt.position.set(0, 2.75, 0.425);
    fpGroup.add(frame, canvasArt);

    root.add(fpGroup);

    const chairGroup = new THREE.Group();
    chairGroup.position.set(3.55, 0, -0.55);
    chairGroup.rotation.set(0, -0.68, 0);

    const chairFabric = new THREE.MeshStandardMaterial({ color: 0x73232c, roughness: 0.86 });
    const chairWood = new THREE.MeshStandardMaterial({ color: 0x3b2110, roughness: 0.55 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.34, 0.98), chairFabric);
    seat.position.set(0, 0.36, 0);
    seat.castShadow = true;
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.82, 0.26), chairFabric);
    backrest.position.set(0, 0.82, -0.36);
    backrest.rotation.set(-0.14, 0, 0);
    backrest.castShadow = true;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.56, 0.95), chairFabric);
    armL.position.set(-0.46, 0.52, 0);
    armL.castShadow = true;
    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.56, 0.95), chairFabric);
    armR.position.set(0.46, 0.52, 0);
    armR.castShadow = true;

    const throwBlanket = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.52, 0.34),
      new THREE.MeshStandardMaterial({ color: 0xefe5d4, roughness: 0.92 })
    );
    throwBlanket.position.set(0.42, 0.64, 0.16);
    throwBlanket.rotation.set(0.08, 0.1, -0.12);

    [
      [-0.4, -0.38],
      [0.4, -0.38],
      [-0.4, 0.38],
      [0.4, 0.38],
    ].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.22, 8), chairWood);
      leg.position.set(lx, 0.11, lz);
      chairGroup.add(leg);
    });

    chairGroup.add(seat, backrest, armL, armR, throwBlanket);
    root.add(chairGroup);

    const tableGroup = new THREE.Group();
    tableGroup.position.set(4.47, 0, 0.28);

    const tabletop = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 24), chairWood);
    tabletop.position.set(0, 0.68, 0);
    tabletop.castShadow = true;
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.66, 12), chairWood);
    pedestal.position.set(0, 0.34, 0);
    const tableBase = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.04, 18), chairWood);
    tableBase.position.set(0, 0.02, 0);

    const lampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 0.26, 16),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.85, roughness: 0.25 })
    );
    lampBase.position.set(0.08, 0.83, -0.08);
    const lampShade = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.26, 20, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0xfff0d4,
        emissive: 0xffba5c,
        emissiveIntensity: 0.75,
        side: THREE.DoubleSide,
      })
    );
    lampShade.position.set(0.08, 1.05, -0.08);

    const mug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.06, 0.13, 16),
      new THREE.MeshStandardMaterial({ color: 0x99172c, roughness: 0.3 })
    );
    mug.position.set(-0.16, 0.77, 0.14);

    tableGroup.add(tabletop, pedestal, tableBase, lampBase, lampShade, mug);
    root.add(tableGroup);

    const wreathGroup = new THREE.Group();
    wreathGroup.position.set(-4.25, 5.5, -3.41);
    wreathGroup.scale.setScalar(1.15);

    const wreathRadius = 0.44;
    const wreathCore = new THREE.Mesh(
      new THREE.TorusGeometry(wreathRadius, 0.085, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0x11361d, roughness: 0.92 })
    );
    wreathGroup.add(wreathCore);

    const wreathSprayTex = createPineSprayTexture('fraser');
    const wreathSprayMat = new THREE.MeshStandardMaterial({
      map: wreathSprayTex,
      alphaTest: 0.34,
      side: THREE.DoubleSide,
      roughness: 0.78,
    });
    const wFrondGeom = new THREE.PlaneGeometry(0.32, 0.36);
    const sprigCount = 34;
    for (let s = 0; s < sprigCount; s++) {
      const theta = (s / sprigCount) * Math.PI * 2;
      const radialOff = ((s % 3) - 1) * 0.035;
      const r = wreathRadius + radialOff;
      const sprig = new THREE.Mesh(wFrondGeom, wreathSprayMat);
      sprig.position.set(
        Math.cos(theta) * r,
        Math.sin(theta) * r,
        0.04 + (s % 4) * 0.012
      );
      sprig.rotation.set(
        0.22 * Math.sin(s * 1.7),
        0.22 * Math.cos(s * 1.3),
        theta + 0.35
      );
      wreathGroup.add(sprig);
    }

    const wreathConeProto = createRealisticPineconePrototype();
    const wBerryMat = new THREE.MeshStandardMaterial({ color: 0xb81428, roughness: 0.22 });
    [0.45, 1.15, 2.05, 2.75, 3.65, 4.35, 5.15, 5.85].forEach((ang) => {
      const cone = wreathConeProto.clone();
      cone.traverse((c) => {
        c.castShadow = false;
      });
      cone.position.set(
        Math.cos(ang) * (wreathRadius + 0.02),
        Math.sin(ang) * (wreathRadius + 0.02) + 0.04,
        0.095
      );
      cone.rotation.set(-0.25, ang * 0.3, 0.12 * Math.sin(ang));
      cone.scale.setScalar(0.85);
      wreathGroup.add(cone);

      const bAng = ang + 0.34;
      for (let b = 0; b < 3; b++) {
        const berry = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), wBerryMat);
        berry.position.set(
          Math.cos(bAng + b * 0.06) * (wreathRadius + (b - 1) * 0.04),
          Math.sin(bAng + b * 0.06) * (wreathRadius + (b - 1) * 0.04),
          0.095
        );
        wreathGroup.add(berry);
      }
    });

    const glowTex = createLightGlowTexture();
    const wBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffe4a3,
      emissiveIntensity: 3.0,
      toneMapped: false,
    });
    for (let l = 0; l < 18; l++) {
      const lAng = (l / 18) * Math.PI * 2 + 0.15;
      const lr = wreathRadius + Math.sin(l * 2.3) * 0.05;
      const lx = Math.cos(lAng) * lr;
      const ly = Math.sin(lAng) * lr;

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), wBulbMat);
      bulb.position.set(lx, ly, 0.1);

      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffe8b3,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      halo.position.set(lx, ly, 0.11);
      halo.scale.setScalar(0.14);
      wreathGroup.add(bulb, halo);
    }

    const twineMat = new THREE.MeshStandardMaterial({ color: 0x9c8265, roughness: 0.9 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb89246,
      metalness: 0.85,
      roughness: 0.32,
    });
    [
      { x: -0.055, y: -0.05, rotZ: 0.08, ropeLen: 0.36 },
      { x: 0.065, y: -0.01, rotZ: -0.1, ropeLen: 0.31 },
    ].forEach((bellCfg) => {
      const rope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.005, 0.005, bellCfg.ropeLen, 6),
        twineMat
      );
      rope.position.set(bellCfg.x * 0.65, 0.36 - bellCfg.ropeLen * 0.5, 0.055);
      rope.rotation.set(0, 0, bellCfg.rotZ * 0.6);

      const bell = new THREE.Group();
      bell.position.set(bellCfg.x, bellCfg.y, 0.065);
      bell.rotation.set(0, 0, bellCfg.rotZ);

      const bellBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.056, 0.115, 16),
        brassMat
      );
      const bellRim = new THREE.Mesh(
        new THREE.TorusGeometry(0.056, 0.006, 8, 18),
        brassMat
      );
      bellRim.position.set(0, -0.055, 0);
      bellRim.rotation.set(Math.PI / 2, 0, 0);

      const clapper = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.006, 0.035, 6),
        brassMat
      );
      clapper.position.set(0, -0.068, 0);

      bell.add(bellBody, bellRim, clapper);
      wreathGroup.add(rope, bell);
    });

    const velvetBowMat = new THREE.MeshStandardMaterial({
      color: 0x8f0f22,
      roughness: 0.88,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const bowTopGroup = new THREE.Group();
    bowTopGroup.position.set(0, wreathRadius - 0.02, 0.11);

    const bowKnot = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.065, 0.05),
      velvetBowMat
    );
    bowTopGroup.add(bowKnot);

    [-1, 1].forEach((side) => {
      const loop = new THREE.Mesh(
        new THREE.TorusGeometry(0.095, 0.034, 8, 20, Math.PI * 1.35),
        velvetBowMat
      );
      loop.position.set(side * 0.115, 0.03, 0.01);
      loop.rotation.set(0.18, side * 0.25, side * -0.45);
      loop.scale.set(1.25, 0.85, 0.45);

      const ribbonTail = new THREE.Mesh(
        new THREE.BoxGeometry(0.078, 0.34, 0.012),
        velvetBowMat
      );
      ribbonTail.position.set(side * 0.11, -0.17, 0.02);
      ribbonTail.rotation.set(0.08, side * 0.12, side * 0.28);

      bowTopGroup.add(loop, ribbonTail);
    });

    wreathGroup.add(bowTopGroup);
    root.add(wreathGroup);

    function createVintagePaintingTexture(subject) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 320;
      const ctx = c.getContext('2d');

      const bg = ctx.createLinearGradient(0, 0, 256, 320);
      bg.addColorStop(0, '#5a634b');
      bg.addColorStop(0.55, '#464f39');
      bg.addColorStop(1, '#343b2a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 320);

      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,235,0.035)' : 'rgba(20,24,15,0.045)';
        ctx.fillRect((i * 47) % 240, (i * 73) % 300, 38, 12);
      }

      if (subject === 'cardinal') {
        ctx.strokeStyle = '#3b2514';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(20, 255);
        ctx.quadraticCurveTo(130, 235, 238, 265);
        ctx.stroke();
        ctx.strokeStyle = '#254a2b';
        ctx.lineWidth = 3;
        for (let n = 0; n < 28; n++) {
          const bx = 28 + n * 7;
          ctx.beginPath();
          ctx.moveTo(bx, 248);
          ctx.lineTo(bx - 12, 224 + (n % 3) * 6);
          ctx.stroke();
        }
        ctx.fillStyle = '#a81c28';
        ctx.beginPath();
        ctx.ellipse(132, 165, 34, 46, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(150, 195);
        ctx.lineTo(192, 275);
        ctx.lineTo(172, 280);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(106, 128);
        ctx.lineTo(118, 86);
        ctx.lineTo(136, 125);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#1c1817';
        ctx.beginPath();
        ctx.arc(110, 124, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e06d24';
        ctx.beginPath();
        ctx.moveTo(102, 120);
        ctx.lineTo(84, 126);
        ctx.lineTo(102, 132);
        ctx.closePath();
        ctx.fill();
      } else if (subject === 'hat') {
        ctx.fillStyle = '#3d2616';
        ctx.fillRect(0, 245, 256, 75);
        ctx.strokeStyle = '#204526';
        ctx.lineWidth = 5;
        for (let b = 0; b < 24; b++) {
          ctx.beginPath();
          ctx.moveTo(85, 215);
          ctx.lineTo(24 + (b % 7) * 14, 115 + (b % 5) * 22);
          ctx.stroke();
        }
        ctx.fillStyle = '#9e1928';
        ctx.beginPath();
        ctx.moveTo(95, 225);
        ctx.quadraticCurveTo(135, 105, 195, 155);
        ctx.lineTo(222, 212);
        ctx.lineTo(175, 225);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f2ece1';
        ctx.beginPath();
        ctx.roundRect(88, 208, 96, 26, 12);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(224, 214, 14, 0, Math.PI * 2);
        ctx.fill();
      } else if (subject === 'reindeer') {
        const snowGrad = ctx.createLinearGradient(0, 268, 0, 320);
        snowGrad.addColorStop(0, '#cfd8d3');
        snowGrad.addColorStop(1, '#aeb9b3');
        ctx.fillStyle = snowGrad;
        ctx.fillRect(0, 268, 256, 52);

        ctx.fillStyle = 'rgba(30, 35, 25, 0.25)';
        ctx.beginPath();
        ctx.ellipse(122, 286, 62, 10, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#4a2914';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(86, 206);
        ctx.lineTo(76, 246);
        ctx.lineTo(72, 282);
        ctx.moveTo(146, 204);
        ctx.lineTo(156, 245);
        ctx.lineTo(150, 280);
        ctx.stroke();

        ctx.fillStyle = '#6e4022';
        ctx.beginPath();
        ctx.ellipse(116, 188, 46, 25, -0.08, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#5c3419';
        ctx.beginPath();
        ctx.ellipse(68, 178, 10, 6, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8dfd1';
        ctx.beginPath();
        ctx.arc(64, 181, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#6e4022';
        ctx.beginPath();
        ctx.moveTo(138, 178);
        ctx.quadraticCurveTo(152, 138, 162, 112);
        ctx.lineTo(182, 118);
        ctx.quadraticCurveTo(174, 156, 158, 196);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#e6dccb';
        ctx.beginPath();
        ctx.ellipse(166, 155, 11, 24, 0.22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#754424';
        ctx.beginPath();
        ctx.ellipse(176, 112, 18, 12, 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(193, 116, 12, 7.5, 0.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#24150e';
        ctx.beginPath();
        ctx.arc(204, 117, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(178, 109, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff8eb';
        ctx.beginPath();
        ctx.arc(179, 108, 0.9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#5e351a';
        ctx.beginPath();
        ctx.ellipse(160, 104, 10, 4.5, -0.55, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#6e4022';
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(96, 206);
        ctx.lineTo(94, 246);
        ctx.lineTo(92, 284);
        ctx.moveTo(154, 200);
        ctx.lineTo(182, 224);
        ctx.lineTo(172, 254);
        ctx.stroke();

        ctx.fillStyle = '#241710';
        ctx.fillRect(68, 280, 8, 5);
        ctx.fillRect(88, 282, 8, 5);
        ctx.fillRect(146, 278, 8, 5);
        ctx.fillRect(168, 252, 8, 5);

        ctx.strokeStyle = '#9e1b2b';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(140, 148);
        ctx.quadraticCurveTo(160, 168, 174, 178);
        ctx.stroke();

        ctx.fillStyle = '#d4af37';
        ctx.beginPath();
        ctx.arc(174, 184, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#9c7854';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(166, 101);
        ctx.quadraticCurveTo(154, 74, 142, 48);
        ctx.moveTo(157, 80);
        ctx.lineTo(168, 64);
        ctx.moveTo(150, 65);
        ctx.lineTo(136, 56);
        ctx.moveTo(174, 100);
        ctx.quadraticCurveTo(182, 70, 198, 44);
        ctx.moveTo(179, 82);
        ctx.lineTo(196, 72);
        ctx.moveTo(187, 64);
        ctx.lineTo(176, 48);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#4a2813';
        ctx.fillRect(194, 255, 10, 65);
        ctx.fillStyle = '#5c341b';
        ctx.fillRect(212, 252, 11, 68);

        ctx.fillStyle = '#6b3e22';
        ctx.beginPath();
        ctx.ellipse(234, 214, 11, 6, -0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e5dac6';
        ctx.beginPath();
        ctx.ellipse(236, 217, 7, 3.8, -0.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#6b3e22';
        ctx.beginPath();
        ctx.moveTo(150, 212);
        ctx.quadraticCurveTo(175, 216, 216, 214);
        ctx.quadraticCurveTo(234, 222, 232, 256);
        ctx.quadraticCurveTo(212, 272, 180, 270);
        ctx.quadraticCurveTo(148, 266, 146, 236);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#63381e';
        ctx.fillRect(150, 252, 11, 68);
        ctx.fillRect(172, 256, 11, 64);

        ctx.fillStyle = '#6e4225';
        ctx.beginPath();
        ctx.moveTo(148, 224);
        ctx.lineTo(158, 156);
        ctx.lineTo(182, 160);
        ctx.lineTo(184, 226);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#e5dac6';
        ctx.beginPath();
        ctx.ellipse(154, 224, 9, 24, 0.12, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#78492a';
        ctx.beginPath();
        ctx.ellipse(170, 150, 19, 13, -0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(149, 157, 14, 9, -0.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#3d2212';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(155, 145);
        ctx.lineTo(159, 165);
        ctx.moveTo(159, 158);
        ctx.lineTo(182, 154);
        ctx.stroke();

        ctx.fillStyle = '#24150e';
        ctx.beginPath();
        ctx.arc(136, 159, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(165, 146, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff8eb';
        ctx.beginPath();
        ctx.arc(164, 145, 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5e351a';
        ctx.beginPath();
        ctx.ellipse(188, 142, 10, 4.8, 0.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#a3805c';
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(165, 137);
        ctx.quadraticCurveTo(155, 106, 145, 78);
        ctx.moveTo(158, 116);
        ctx.lineTo(168, 100);
        ctx.moveTo(151, 98);
        ctx.lineTo(138, 88);
        ctx.moveTo(177, 137);
        ctx.quadraticCurveTo(189, 106, 205, 78);
        ctx.moveTo(185, 116);
        ctx.lineTo(175, 99);
        ctx.moveTo(195, 98);
        ctx.lineTo(209, 88);
        ctx.stroke();

        ctx.fillStyle = '#9c1927';
        ctx.beginPath();
        ctx.moveTo(28, 320);
        ctx.lineTo(30, 178);
        ctx.quadraticCurveTo(32, 144, 62, 140);
        ctx.lineTo(98, 140);
        ctx.quadraticCurveTo(126, 144, 130, 178);
        ctx.lineTo(132, 320);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#75101b';
        ctx.fillRect(46, 165, 7, 155);
        ctx.fillStyle = '#f2ece1';
        ctx.fillRect(72, 152, 16, 168);

        ctx.strokeStyle = '#871420';
        ctx.lineWidth = 22;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(38, 168);
        ctx.quadraticCurveTo(34, 206, 56, 214);
        ctx.stroke();
        ctx.fillStyle = '#1f1a18';
        ctx.beginPath();
        ctx.ellipse(60, 214, 12, 9, 0.1, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#9c1927';
        ctx.lineWidth = 20;
        ctx.beginPath();
        ctx.moveTo(120, 164);
        ctx.quadraticCurveTo(138, 178, 154, 198);
        ctx.stroke();
        ctx.fillStyle = '#f2ece1';
        ctx.beginPath();
        ctx.arc(151, 194, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1f1a18';
        ctx.beginPath();
        ctx.ellipse(158, 202, 11, 8.5, 0.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1f1a18';
        ctx.fillRect(30, 228, 100, 16);
        ctx.strokeStyle = '#d4af37';
        ctx.lineWidth = 4;
        ctx.strokeRect(68, 224, 24, 24);
        ctx.strokeStyle = '#9c1927';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(86, 244);
        ctx.lineTo(94, 294);
        ctx.moveTo(82, 244);
        ctx.lineTo(78, 288);
        ctx.stroke();

        ctx.fillStyle = '#f5f0e6';
        ctx.beginPath();
        ctx.ellipse(80, 136, 27, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8b89a';
        ctx.beginPath();
        ctx.arc(80, 104, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2b1e19';
        ctx.beginPath();
        ctx.arc(74, 101, 1.8, 0, Math.PI * 2);
        ctx.arc(86, 101, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d98273';
        ctx.beginPath();
        ctx.arc(80, 106, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#9c1927';
        ctx.beginPath();
        ctx.moveTo(62, 94);
        ctx.quadraticCurveTo(82, 54, 106, 86);
        ctx.lineTo(102, 94);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#f5f0e6';
        ctx.beginPath();
        ctx.roundRect(60, 88, 42, 10, 5);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(108, 88, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    const galleryWallGroup = new THREE.Group();
    galleryWallGroup.position.set(4.65, 3.2, -3.44);
    galleryWallGroup.scale.setScalar(1.55);

    const galleryGoldMat = new THREE.MeshStandardMaterial({
      color: 0xc9a34e,
      metalness: 0.82,
      roughness: 0.28,
    });
    const galleryInnerTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe6c875,
      metalness: 0.85,
      roughness: 0.22,
    });

    const frameSpecs = [
      { x: -0.62, y: 0.82, w: 0.72, h: 0.62, subject: 'cardinal' },
      { x: 0.48, y: 0.88, w: 0.96, h: 0.74, subject: 'hat' },
      { x: -0.68, y: -0.22, w: 0.96, h: 1.24, subject: 'reindeer' },
      { x: 0.52, y: -0.34, w: 1.12, h: 1.48, subject: 'santa' },
    ];

    frameSpecs.forEach((spec) => {
      const fGroup = new THREE.Group();
      fGroup.position.set(spec.x, spec.y, 0.015);

      const frameShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(spec.w + 0.05, spec.h + 0.05),
        new THREE.MeshBasicMaterial({
          color: 0x1a120b,
          transparent: true,
          opacity: 0.13,
        })
      );
      frameShadow.position.set(-0.022, -0.025, -0.022);

      const outerFrame = new THREE.Mesh(
        new THREE.BoxGeometry(spec.w, spec.h, 0.045),
        galleryGoldMat
      );
      const innerLip = new THREE.Mesh(
        new THREE.BoxGeometry(spec.w - 0.09, spec.h - 0.09, 0.052),
        galleryInnerTrimMat
      );
      const artPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(spec.w - 0.14, spec.h - 0.14),
        new THREE.MeshStandardMaterial({
          map: createVintagePaintingTexture(spec.subject),
          roughness: 0.68,
        })
      );
      artPlane.position.set(0, 0, 0.028);

      fGroup.add(frameShadow, outerFrame, innerLip, artPlane);
      galleryWallGroup.add(fGroup);
    });

    root.add(galleryWallGroup);

    const extGroup = new THREE.Group();
    extGroup.position.set(0, 0, -5.8);

    const skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 14),
      new THREE.MeshBasicMaterial({ color: 0x16263b })
    );
    skyBackdrop.position.set(0, 3.5, -4.5);

    const extSnow = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 9),
      new THREE.MeshStandardMaterial({ color: 0xe6eff7, roughness: 0.85 })
    );
    extSnow.rotation.set(-Math.PI / 2, 0, 0);
    extSnow.position.set(0, 0.1, -1.5);
    extGroup.add(skyBackdrop, extSnow);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x23423b, roughness: 0.9 });
    const pineSnowMat = new THREE.MeshStandardMaterial({ color: 0xdce8f2, roughness: 0.85 });
    [-3.2, 2.8, 4.1].forEach((px) => {
      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0.1, -2.8);
      const p1 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.8, 10), pineMat);
      p1.position.set(0, 1.5, 0);
      const p2 = new THREE.Mesh(new THREE.ConeGeometry(0.58, 1.8, 10), pineSnowMat);
      p2.position.set(0, 2.2, 0);
      pGroup.add(p1, p2);
      extGroup.add(pGroup);
    });

    const snowman = buildSnowmanGroup([-0.75, 0.1, -0.35], [0, 0.35, 0], 0.92);
    extGroup.add(snowman);

    const snowSystem = createSnowSystem(260, { x: 7.5, y: 6.2, z: 3.8, offsetZ: -0.8 });
    extGroup.add(snowSystem.mesh);
    root.add(extGroup);

    return { root, snowSystem, hearthLight, fireFlames };
  } else {
    scene.background = new THREE.Color(0x111c2b);
    scene.fog = new THREE.Fog(0x142133, 9, 26);

    const amb = new THREE.AmbientLight(0x9bb8d9, 0.48);
    const dir = new THREE.DirectionalLight(0xd9ebff, 1.15);
    dir.position.set(5, 9, 6);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);

    const porchGlow = new THREE.PointLight(0xffbe6b, 2.6, 10, 2);
    porchGlow.position.set(-3.2, 2.6, -2.5);

    const lampGlow = new THREE.PointLight(0xffd584, 2.4, 9, 2);
    lampGlow.position.set(2.6, 2.9, -0.5);

    root.add(amb, dir, porchGlow, lampGlow);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshStandardMaterial({ color: 0xe8f0f8, roughness: 0.88 })
    );
    ground.rotation.set(-Math.PI / 2, 0, 0);
    ground.position.set(0, -0.08, 0);
    ground.receiveShadow = true;
    root.add(ground);

    const houseGroup = new THREE.Group();
    houseGroup.position.set(-2.4, -0.08, -5.4);
    houseGroup.rotation.set(0, 0.24, 0);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 3.8, 3.8),
      new THREE.MeshStandardMaterial({ color: 0x6e5d4f, roughness: 0.85 })
    );
    body.position.set(0, 1.9, 0);
    body.castShadow = true;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(4.1, 2.1, 4),
      new THREE.MeshStandardMaterial({ color: 0x2b2725, roughness: 0.9 })
    );
    roof.position.set(0, 4.65, 0);
    roof.rotation.set(0, Math.PI / 4, 0);
    roof.castShadow = true;

    const snowRoof = new THREE.Mesh(
      new THREE.ConeGeometry(4.18, 2.08, 4),
      new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.8 })
    );
    snowRoof.position.set(0, 4.74, 0);
    snowRoof.rotation.set(0, Math.PI / 4, 0);

    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 1.3, 0.55),
      new THREE.MeshStandardMaterial({ color: 0x59352b, roughness: 0.88 })
    );
    chimney.position.set(1.4, 5.1, -0.5);
    chimney.castShadow = true;

    houseGroup.add(body, roof, snowRoof, chimney);

    const winPaneMat = new THREE.MeshStandardMaterial({
      color: 0xffcf75,
      emissive: 0xffaa33,
      emissiveIntensity: 1.65,
    });
    const winTrimMat = new THREE.MeshStandardMaterial({ color: 0xf0ece6 });
    [
      [-1.3, 2.5, 1.92],
      [1.3, 2.5, 1.92],
      [-1.3, 1.15, 1.92],
      [1.3, 1.15, 1.92],
    ].forEach(([wx, wy, wz]) => {
      const wGroup = new THREE.Group();
      wGroup.position.set(wx, wy, wz);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.05), winPaneMat);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.06, 0.04), winTrimMat);
      hBar.position.set(0, 0, 0.01);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.1, 0.04), winTrimMat);
      vBar.position.set(0, 0, 0.01);
      wGroup.add(pane, hBar, vBar);
      houseGroup.add(wGroup);
    });

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 1.9, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x6e1724, roughness: 0.7 })
    );
    door.position.set(0, 1.05, 1.92);

    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.055, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0x184d2b, roughness: 0.85 })
    );
    wreath.position.set(0, 1.35, 1.98);

    const porchRoof = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.14, 0.85),
      new THREE.MeshStandardMaterial({ color: 0xf2f7fc, roughness: 0.8 })
    );
    porchRoof.position.set(0, 2.15, 2.25);

    houseGroup.add(door, wreath, porchRoof);
    root.add(houseGroup);

    const fenceGroup = new THREE.Group();
    fenceGroup.position.set(-2.2, -0.08, -2.7);
    fenceGroup.rotation.set(0, 0.12, 0);
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf0f5fa, roughness: 0.8 });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.06, 0.05), fenceMat);
    rail.position.set(0, 0.48, 0);
    fenceGroup.add(rail);
    for (let i = 0; i < 15; i++) {
      const picket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.04), fenceMat);
      picket.position.set(-2.5 + i * 0.36, 0.38, 0);
      picket.castShadow = true;
      fenceGroup.add(picket);
    }
    root.add(fenceGroup);

    const lampGroup = new THREE.Group();
    lampGroup.position.set(2.45, -0.08, -0.65);
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x191c1e,
      metalness: 0.75,
      roughness: 0.35,
    });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.065, 3.1, 10), ironMat);
    post.position.set(0, 1.55, 0);
    post.castShadow = true;

    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xfff1cc,
        emissive: 0xffbe4f,
        emissiveIntensity: 2.8,
        toneMapped: false,
      })
    );
    bulb.position.set(0, 3.15, 0);

    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.14, 12), ironMat);
    cap.position.set(0, 3.34, 0);
    lampGroup.add(post, bulb, cap);
    root.add(lampGroup);

    const snowman = buildSnowmanGroup([-1.95, -0.06, 0.55], [0, 0.48, 0], 0.98);
    root.add(snowman);

    const snowSystem = createSnowSystem(520, { x: 16, y: 9.5, z: 16, offsetZ: 0 });
    root.add(snowSystem.mesh);

    return { root, snowSystem, hearthLight: null, fireFlames: [] };
  }
}

// ============================================================================
// 9. PURE THREE.JS VIEWPORT COMPONENT
// ============================================================================

function ThreeChristmasViewport({
  config,
  ornaments,
  activeOrnamentTool,
  canRemoveOrnaments,
  onPlaceOrnament,
  onRemoveOrnament,
}) {
  const containerRef = useRef(null);
  const sceneStateRef = useRef(null);

  const latestPropsRef = useRef({
    config,
    ornaments,
    activeOrnamentTool,
    canRemoveOrnaments,
    onPlaceOrnament,
    onRemoveOrnament,
  });
  latestPropsRef.current = {
    config,
    ornaments,
    activeOrnamentTool,
    canRemoveOrnaments,
    onPlaceOrnament,
    onRemoveOrnament,
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    const glowTex = createLightGlowTexture();

    const envGroup = new THREE.Group();
    const treeGroup = new THREE.Group();
    const topperGroup = new THREE.Group();
    topperGroup.position.set(0, 4.42, 0);
    const lightsGroup = new THREE.Group();
    const ornamentsGroup = new THREE.Group();
    const giftsGroup = new THREE.Group();

    scene.add(envGroup, treeGroup, topperGroup, lightsGroup, ornamentsGroup, giftsGroup);

    const raycastTargets = [];
    const animationRefs = {
      snowSystem: null,
      hearthLight: null,
      fireFlames: [],
      bulbRecords: [],
    };

    const initialRadius = width / Math.max(height, 1) < 0.85 ? 7.5 : 6.2;
    const target = new THREE.Vector3(0, 2.05, 0);
    const spherical = {
      radius: initialRadius,
      theta: 0,
      phi: 1.52,
    };
    const targetSpherical = {
      radius: initialRadius,
      theta: 0,
      phi: 1.52,
    };
    const damping = 0.08;

    let isDragging = false;
    let pointerDownPos = { x: 0, y: 0 };
    let lastPointerPos = { x: 0, y: 0 };
    let pinchStartDist = 0;
    let pinchStartRadius = initialRadius;
    let hoveredOrnamentId = null;

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();

    function updateCameraFromSpherical() {
      spherical.radius += (targetSpherical.radius - spherical.radius) * damping;
      spherical.theta += (targetSpherical.theta - spherical.theta) * damping;
      spherical.phi += (targetSpherical.phi - spherical.phi) * damping;

      const sinPhi = Math.sin(spherical.phi);
      camera.position.set(
        target.x + spherical.radius * sinPhi * Math.sin(spherical.theta),
        target.y + spherical.radius * Math.cos(spherical.phi),
        target.z + spherical.radius * sinPhi * Math.cos(spherical.theta)
      );
      camera.lookAt(target);
    }

    updateCameraFromSpherical();

    const dom = renderer.domElement;
    dom.style.touchAction = 'none';

    const onPointerDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      isDragging = true;
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastPointerPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (isDragging) {
        const dx = e.clientX - lastPointerPos.x;
        const dy = e.clientY - lastPointerPos.y;
        lastPointerPos = { x: e.clientX, y: e.clientY };

        targetSpherical.theta -= dx * 0.0075;
        targetSpherical.phi = THREE.MathUtils.clamp(
          targetSpherical.phi - dy * 0.0065,
          0.32,
          Math.PI / 2 - 0.04
        );
        return;
      }

      raycaster.setFromCamera(pointerNDC, camera);
      const hits = raycaster.intersectObjects(ornamentsGroup.children, true);
      const hitId =
        latestPropsRef.current.canRemoveOrnaments && hits.length > 0
          ? hits[0].object.userData.ornamentId
          : null;
      if (hitId !== hoveredOrnamentId) {
        hoveredOrnamentId = hitId;
        dom.style.cursor = hitId
          ? 'pointer'
          : latestPropsRef.current.activeOrnamentTool
          ? 'crosshair'
          : 'grab';
      }
    };

    const onPointerUp = (e) => {
      const dist = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      isDragging = false;

      if (dist > 6) return;

      const rect = dom.getBoundingClientRect();
      pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);

      if (latestPropsRef.current.canRemoveOrnaments) {
        const ornHits = raycaster.intersectObjects(ornamentsGroup.children, true);
        if (ornHits.length > 0 && ornHits[0].object.userData.ornamentId) {
          latestPropsRef.current.onRemoveOrnament(ornHits[0].object.userData.ornamentId);
          return;
        }
      }

      const tool = latestPropsRef.current.activeOrnamentTool;
      if (!tool) return;

      const treeHits = raycaster.intersectObjects(raycastTargets, false);
      if (treeHits.length > 0) {
        const hitPoint = treeHits[0].point.clone();
        const radialNormal = new THREE.Vector3(hitPoint.x, 0.28, hitPoint.z).normalize();
        const outwardClearance = tool === 'berry' ? 0.005 : 0.024;
        const placedPos = hitPoint.addScaledVector(radialNormal, outwardClearance);

        latestPropsRef.current.onPlaceOrnament({
          id: `orn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: tool,
          position: [placedPos.x, placedPos.y, placedPos.z],
          normal: [radialNormal.x, radialNormal.y, radialNormal.z],
          scale: 0.95 + Math.random() * 0.14,
        });
      }
    };

    const onWheel = (e) => {
      e.preventDefault();
      targetSpherical.radius = THREE.MathUtils.clamp(
        targetSpherical.radius + e.deltaY * 0.0045,
        2.8,
        10.5
      );
    };

    const onTouchStart = (e) => {
      if (e.touches.length === 2) {
        isDragging = false;
        pinchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchStartRadius = targetSpherical.radius;
      }
    };

    const onTouchMove = (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        const currentDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const ratio = pinchStartDist / Math.max(currentDist, 10);
        targetSpherical.radius = THREE.MathUtils.clamp(
          pinchStartRadius * ratio,
          2.8,
          10.5
        );
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    dom.addEventListener('touchstart', onTouchStart, { passive: true });
    dom.addEventListener('touchmove', onTouchMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const startTimeMs = performance.now();
    let rafId = 0;

    function animate() {
      rafId = requestAnimationFrame(animate);
      const elapsed = (performance.now() - startTimeMs) * 0.001;

      updateCameraFromSpherical();

      if (topperGroup.children.length > 0) {
        topperGroup.rotation.y = Math.sin(elapsed * 0.6) * 0.14;
      }

      if (animationRefs.hearthLight) {
        animationRefs.hearthLight.intensity =
          3.2 + Math.sin(elapsed * 7.5) * 0.32 + Math.cos(elapsed * 12.3) * 0.18;
      }
      if (animationRefs.fireFlames.length > 0) {
        animationRefs.fireFlames.forEach((flame, idx) => {
          flame.scale.y = 0.88 + Math.sin(elapsed * 9 + idx * 2.1) * 0.22;
          flame.scale.x = 0.92 + Math.cos(elapsed * 7 + idx * 1.4) * 0.12;
        });
      }

      const { lightsEnabled, lightMode } = latestPropsRef.current.config;
      if (lightsEnabled && animationRefs.bulbRecords.length > 0) {
        for (let i = 0; i < animationRefs.bulbRecords.length; i++) {
          const rec = animationRefs.bulbRecords[i];
          let intensity = 3.0;
          let spriteScale = rec.baseSpriteScale;
          let spriteOpacity = 0.85;

          if (lightMode === 'twinkle') {
            const wave = Math.sin(elapsed * rec.speed + rec.phase);
            const sparkle = Math.pow(Math.max(0, wave), 2);
            intensity = 0.6 + sparkle * 3.8;
            spriteScale = rec.baseSpriteScale * (0.45 + sparkle * 0.95);
            spriteOpacity = 0.25 + sparkle * 0.72;
          }

          rec.filament.material.emissiveIntensity = intensity;
          rec.sprite.scale.setScalar(spriteScale);
          rec.sprite.material.opacity = spriteOpacity;
        }
      }

      for (let i = 0; i < ornamentsGroup.children.length; i++) {
        const ornObj = ornamentsGroup.children[i];
        const base = ornObj.userData.baseScale || 1;
        const targetS =
          ornObj.userData.ornamentId === hoveredOrnamentId ? base * 1.18 : base;
        ornObj.scale.lerp(new THREE.Vector3(targetS, targetS, targetS), 0.18);
      }

      if (animationRefs.snowSystem) {
        animationRefs.snowSystem.update(elapsed);
      }

      renderer.render(scene, camera);
    }

    sceneStateRef.current = {
      renderer,
      scene,
      glowTex,
      envGroup,
      treeGroup,
      topperGroup,
      lightsGroup,
      ornamentsGroup,
      giftsGroup,
      raycastTargets,
      animationRefs,
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      dom.removeEventListener('touchstart', onTouchStart);
      dom.removeEventListener('touchmove', onTouchMove);

      clearGroup(envGroup);
      clearGroup(treeGroup);
      clearGroup(topperGroup);
      clearGroup(lightsGroup);
      clearGroup(ornamentsGroup);
      clearGroup(giftsGroup);

      glowTex.dispose();
      if (scene.environment) scene.environment.dispose();
      renderer.dispose();
      if (dom.parentNode === container) {
        container.removeChild(dom);
      }
      sceneStateRef.current = null;
    };
  }, []);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;

    clearGroup(st.envGroup);
    if (st.scene.environment) {
      st.scene.environment.dispose();
    }
    st.scene.environment = createProceduralEnvTexture(
      st.renderer,
      config.environmentMode
    );

    const { root, snowSystem, hearthLight, fireFlames } = buildEnvironmentGroup(
      config.environmentMode,
      st.scene
    );
    st.envGroup.add(root);
    st.animationRefs.snowSystem = snowSystem;
    st.animationRefs.hearthLight = hearthLight;
    st.animationRefs.fireFlames = fireFlames;
  }, [config.environmentMode]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;

    clearGroup(st.treeGroup);
    const treeMesh = buildRealisticChristmasTreeGroup(
      config.treeStyle,
      st.raycastTargets
    );
    st.treeGroup.add(treeMesh);
  }, [config.treeStyle]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;

    clearGroup(st.topperGroup);
    const topperMesh = buildTopperGroup(config.topperStyle);
    st.topperGroup.add(topperMesh);
  }, [config.topperStyle]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;

    clearGroup(st.lightsGroup);
    const { group, bulbRecords } = buildStringLightsGroup(
      config.treeStyle,
      config.lightColor,
      config.lightsEnabled,
      st.glowTex
    );
    st.lightsGroup.add(group);
    st.animationRefs.bulbRecords = bulbRecords;
  }, [config.treeStyle, config.lightColor, config.lightsEnabled]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;

    clearGroup(st.ornamentsGroup);
    ornaments.forEach((orn) => {
      st.ornamentsGroup.add(buildOrnamentMesh(orn));
    });
  }, [ornaments]);

  useEffect(() => {
    const st = sceneStateRef.current;
    if (!st) return;

    clearGroup(st.giftsGroup);
    const giftsMesh = buildGiftsAndSkirtGroup(
      config.giftLayout,
      config.environmentMode
    );
    st.giftsGroup.add(giftsMesh);
  }, [config.giftLayout, config.environmentMode]);

  return <div ref={containerRef} className="w-full h-full" />;
}

// ============================================================================
// 10. DECEMBER 25TH TIME-LOCK COUNTDOWN & ENVELOPE COMPONENTS
// ============================================================================

function useDec25Status() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const year = now.getFullYear();
  const dec25 = new Date(year, 11, 25, 0, 0, 0);
  const realDateUnlocked = now >= dec25;
  const isUnlocked = realDateUnlocked;

  const diffMs = Math.max(0, dec25.getTime() - now.getTime());
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diffMs / (1000 * 60)) % 60);
  const seconds = Math.floor((diffMs / 1000) % 60);

  return {
    isUnlocked,
    isLocalPreviewOverride: isUnlocked && !realDateUnlocked,
    countdown: { days, hours, minutes, seconds },
    year,
  };
}

function SealedEnvelopeCard({ envelopeStyleId, isUnlocked, onClick, selected = false }) {
  const design =
    ENVELOPE_DESIGNS.find((d) => d.id === envelopeStyleId) || ENVELOPE_DESIGNS[0];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative w-full aspect-[16/10] rounded-2xl bg-gradient-to-br ${design.bgClass} border-2 ${
        selected ? 'border-amber-300 ring-2 ring-amber-300/50' : design.borderClass
      } shadow-xl overflow-hidden transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl text-left`}
    >
      <div
        className="absolute inset-2.5 rounded-xl border border-dashed opacity-45 pointer-events-none"
        style={{ borderColor: design.accentColor }}
      />

      <svg
        viewBox="0 0 320 200"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <polygon points="0,200 160,96 320,200" fill="rgba(0,0,0,0.16)" />
        <polygon points="0,0 140,104 0,200" fill="rgba(255,255,255,0.03)" />
        <polygon points="320,0 180,104 320,200" fill="rgba(255,255,255,0.03)" />
        <polygon
          points="0,0 160,114 320,0"
          fill={design.flapColor}
          stroke={design.accentColor}
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />
      </svg>

      <div
        className="absolute top-3.5 right-3.5 w-10 h-12 rounded-sm border border-dashed flex flex-col items-center justify-center opacity-80 bg-black/15"
        style={{ borderColor: design.accentColor, color: design.accentColor }}
      >
        <Star className="w-4 h-4" />
        <span className="text-[8px] font-semibold tracking-wider uppercase mt-0.5">
          DEC 25
        </span>
      </div>

      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          className="w-12 h-12 rounded-full shadow-lg flex items-center justify-center border-2 border-white/25 transition-transform duration-300 group-hover:scale-110"
          style={{ backgroundColor: design.sealBg }}
        >
          {isUnlocked ? (
            <Unlock className="w-5 h-5 text-amber-50" />
          ) : (
            <Lock className="w-5 h-5 text-amber-50" />
          )}
        </div>
      </div>

      <div className="absolute bottom-3 left-3.5 right-3.5 flex items-center justify-between">
        <span
          className="text-[11px] font-medium tracking-wide px-2.5 py-0.5 rounded-full bg-black/30 backdrop-blur-sm"
          style={{
            color: design.id === 'ivory' ? '#1d5e3a' : '#f7e7c4',
          }}
        >
          {design.tagText}
        </span>
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full flex items-center gap-1 bg-black/40 backdrop-blur-sm text-amber-200">
          {isUnlocked ? (
            <>
              <Mail className="w-3 h-3" /> Tap to Open
            </>
          ) : (
            <>
              <Lock className="w-3 h-3" /> Sealed
            </>
          )}
        </span>
      </div>
    </button>
  );
}

// ============================================================================
// 11. MAIN APPLICATION COMPONENT
// ============================================================================

export default function App() {
  const [activeTreeId, setActiveTreeId] = useState(() => getOrCreateLocalTreeId());

  const [sharedOwnerNameFromUrl] = useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('owner') || '';
    }
    return '';
  });

  const [loadStatus, setLoadStatus] = useState('loading');
  const [loadErrorMessage, setLoadErrorMessage] = useState('');
  const [treeExistsInCloud, setTreeExistsInCloud] = useState(false);

  const [isOwnerAuthenticated, setIsOwnerAuthenticated] = useState(false);
  const [ownerToken, setOwnerToken] = useState('');
  const [ownerProfile, setOwnerProfile] = useState(null);

  const [isOwnerLoginModalOpen, setIsOwnerLoginModalOpen] = useState(false);
  const [loginPinInput, setLoginPinInput] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isVerifyingPin, setIsVerifyingPin] = useState(false);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountNameInput, setAccountNameInput] = useState('');
  const [accountPinInput, setAccountPinInput] = useState('');
  const [startFreshTree, setStartFreshTree] = useState(false);
  const [isSavingAccount, setIsSavingAccount] = useState(false);

  const [config, setConfig] = useState(DEFAULT_TREE_CONFIG);
  const [ornaments, setOrnaments] = useState([]);
  // Always-current copies, so rapid taps never work from a stale list
  const configRef = useRef(config);
  const ornamentsRef = useRef(ornaments);
  configRef.current = config;
  ornamentsRef.current = ornaments;
  const [sealedEnvelopes, setSealedEnvelopes] = useState([]);
  const [unlockedMessages, setUnlockedMessages] = useState([]);
  const [isFetchingUnlocked, setIsFetchingUnlocked] = useState(false);

  const [isPanelOpen, setIsPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [activeTab, setActiveTab] = useState('ornaments');
  const [activeOrnamentTool, setActiveOrnamentTool] = useState('velvet');

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [senderName, setSenderName] = useState('');
  const [messageBody, setMessageBody] = useState('');
  const [selectedEnvelope, setSelectedEnvelope] = useState('crimson');
  const [attachedPhotos, setAttachedPhotos] = useState([]);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);
  const photoInputRef = useRef(null);
  const [songQuery, setSongQuery] = useState('');
  const [remoteSongs, setRemoteSongs] = useState([]);
  const [isSearchingSongs, setIsSearchingSongs] = useState(false);
  const [selectedSong, setSelectedSong] = useState(null);
  const [clipStartSec, setClipStartSec] = useState(0);
  const [clipDurationSec, setClipDurationSec] = useState(DEFAULT_PREVIEW_CLIP_SECONDS);
  // Length of what can be cut: null = still loading, 0 = cannot be cut
  const [sourceDurationSec, setSourceDurationSec] = useState(null);
  const [songSearchFailed, setSongSearchFailed] = useState(false);
  const [isSongDropdownOpen, setIsSongDropdownOpen] = useState(false);
  const [isSubmittingMsg, setIsSubmittingMsg] = useState(false);

  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [lockedNoticeOpen, setLockedNoticeOpen] = useState(false);
  const [openedMessage, setOpenedMessage] = useState(null);

  const [toastMessage, setToastMessage] = useState('');

  const { isUnlocked, isLocalPreviewOverride, countdown, year } = useDec25Status();

  const toastTimerRef = useRef(null);
  const showToast = useCallback((msg) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage('');
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(
    () => () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    },
    []
  );

  // The server said our owner session is gone (expired / PIN changed elsewhere)
  const handleOwnerSessionExpired = useCallback(() => {
    storageService.saveOwnerToken(activeTreeId, '');
    setIsOwnerAuthenticated(false);
    setOwnerToken('');
    setUnlockedMessages([]);
    setOpenedMessage(null);
    setIsAccountModalOpen(false);
    setActiveTab('ornaments');
    showToast('Your owner session expired. Please sign in again with your PIN.');
  }, [activeTreeId, showToast]);

  const reportOwnerActionError = useCallback(
    (err, fallbackMessage) => {
      console.error(err);
      if (err?.message === 'NOT_OWNER') {
        handleOwnerSessionExpired();
      } else {
        showToast(describeStorageError(err, fallbackMessage));
      }
    },
    [handleOwnerSessionExpired, showToast]
  );

  const loadTreeFromCloud = useCallback(async () => {
    setLoadStatus('loading');
    setLoadErrorMessage('');
    try {
      const state = await storageService.loadPublicTreeState(activeTreeId);
      setTreeExistsInCloud(state.existsInCloud);
      setOwnerProfile(state.ownerProfile);
      setConfig(state.config);
      setOrnaments(state.ornaments);
      setSealedEnvelopes(state.envelopes);

      const hasValidSession = await storageService.validateStoredSession(activeTreeId);
      if (hasValidSession) {
        const token = storageService.getSavedOwnerToken(activeTreeId);
        setIsOwnerAuthenticated(true);
        setOwnerToken(token);
        setActiveTab('tree');
      } else {
        setIsOwnerAuthenticated(false);
        setOwnerToken('');
        setActiveTab('ornaments');
      }

      setLoadStatus('ready');
    } catch (err) {
      console.error('Tree load failed:', err);
      setLoadErrorMessage(
        err?.message || 'Unable to connect to the cloud database.'
      );
      setLoadStatus('error');
    }
  }, [activeTreeId]);

  useEffect(() => {
    loadTreeFromCloud();
  }, [loadTreeFromCloud]);

  useEffect(() => {
    if (!isGalleryOpen || !isOwnerAuthenticated || loadStatus !== 'ready') return;
    let active = true;

    async function refreshGallery() {
      try {
        const pub = await storageService.loadPublicTreeState(activeTreeId);
        if (!active) return;
        setSealedEnvelopes(pub.envelopes);

        if (isUnlocked && ownerToken) {
          setIsFetchingUnlocked(true);
          const fullMsgs = await storageService.fetchUnlockedMessagesForOwner(
            activeTreeId,
            ownerToken
          );
          if (active) setUnlockedMessages(fullMsgs);
        }
      } catch (err) {
        if (!active) return;
        if (err?.message === 'LOCKED_UNTIL_DEC_25') {
          setUnlockedMessages([]);
          if (isLocalPreviewOverride && IS_CLOUD_ENABLED) {
            showToast(
              'Supabase server time is before Dec 25—test in local/offline mode to unlock cloud letters early.'
            );
          }
        } else if (err?.message === 'NOT_OWNER') {
          handleOwnerSessionExpired();
        }
      } finally {
        if (active) setIsFetchingUnlocked(false);
      }
    }

    refreshGallery();
    return () => {
      active = false;
    };
  }, [
    isGalleryOpen,
    isOwnerAuthenticated,
    isUnlocked,
    isLocalPreviewOverride,
    ownerToken,
    activeTreeId,
    loadStatus,
    showToast,
    handleOwnerSessionExpired,
  ]);

  useEffect(() => {
    const q = songQuery.trim();
    if (!q || q.length < 2 || parseSongUrl(q)) {
      setRemoteSongs([]);
      setIsSearchingSongs(false);
      return;
    }

    let cancelled = false;
    setIsSearchingSongs(true);
    setSongSearchFailed(false);
    const timer = setTimeout(async () => {
      try {
        const results = await searchItunes(q, 10);
        if (cancelled) return;
        setRemoteSongs(results.filter((r) => r.previewUrl).map(mapItunesTrack));
      } catch {
        if (!cancelled) {
          setRemoteSongs([]);
          setSongSearchFailed(true);
        }
      } finally {
        if (!cancelled) setIsSearchingSongs(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [songQuery]);

  const activeOwnerDisplayName =
    ownerProfile?.name || sharedOwnerNameFromUrl || '';

  const computedTreeHeadline = useMemo(() => {
    if (SITE_TEXTS.defaultTreeHeadline && SITE_TEXTS.defaultTreeHeadline.trim()) {
      return SITE_TEXTS.defaultTreeHeadline.trim();
    }
    if (activeOwnerDisplayName) {
      return `${activeOwnerDisplayName}’s Christmas Tree`;
    }
    return SITE_TEXTS.fallbackTreeHeadline;
  }, [activeOwnerDisplayName]);

  const filteredSongs = useMemo(() => {
    const q = songQuery.trim().toLowerCase();
    const localMatches = !q
      ? CURATED_SONGS
      : CURATED_SONGS.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.artist.toLowerCase().includes(q) ||
            (s.genre && s.genre.toLowerCase().includes(q))
        );

    if (!q || remoteSongs.length === 0) return localMatches;

    const seenKeys = new Set(
      localMatches.map((s) => `${s.title.toLowerCase()}::${s.artist.toLowerCase()}`)
    );
    const dedupedRemote = remoteSongs.filter(
      (r) => !seenKeys.has(`${r.title.toLowerCase()}::${r.artist.toLowerCase()}`)
    );
    return [...localMatches, ...dedupedRemote];
  }, [songQuery, remoteSongs]);

  const updateConfig = useCallback(
    (patch) => {
      if (loadStatus !== 'ready') {
        showToast('Tree is still loading—saving blocked to protect your data.');
        return;
      }
      if (!isOwnerAuthenticated) {
        showToast('Only the Tree Owner can change tree settings.');
        return;
      }
      const previous = configRef.current;
      const next = { ...previous, ...patch };
      configRef.current = next;
      setConfig(next);
      storageService
        .saveTreeConfig(activeTreeId, ownerToken, next)
        .catch((err) => {
          // undo the optimistic change unless a newer change already replaced it
          if (configRef.current === next) {
            configRef.current = previous;
            setConfig(previous);
          }
          reportOwnerActionError(
            err,
            'Could not save tree settings—please check your connection.'
          );
        });
    },
    [activeTreeId, isOwnerAuthenticated, ownerToken, loadStatus, showToast, reportOwnerActionError]
  );

  const handleOpenAccountModal = useCallback(() => {
    if (loadStatus !== 'ready') {
      showToast('Please wait for the tree to finish loading first.');
      return;
    }
    setAccountNameInput(isOwnerAuthenticated ? ownerProfile?.name || '' : '');
    setAccountPinInput('');
    setStartFreshTree(!isOwnerAuthenticated && treeExistsInCloud);
    setIsAccountModalOpen(true);
  }, [loadStatus, isOwnerAuthenticated, ownerProfile, treeExistsInCloud, showToast]);

  const handleCreateOrUpdateAccount = async (e) => {
    e.preventDefault();
    if (loadStatus !== 'ready' || isSavingAccount) return;

    const cleanName = accountNameInput.trim();
    const cleanPin = accountPinInput.trim();
    if (!cleanName) return;

    // An already-claimed tree can never be taken over: start a new one instead
    const wantsFreshTree =
      startFreshTree || (!isOwnerAuthenticated && treeExistsInCloud);
    const pinRequired = !isOwnerAuthenticated || wantsFreshTree;

    if (
      (pinRequired || cleanPin) &&
      (cleanPin.length < MIN_OWNER_PIN_LENGTH ||
        cleanPin.length > MAX_OWNER_PIN_LENGTH)
    ) {
      showToast(
        `Please enter an Owner PIN of ${MIN_OWNER_PIN_LENGTH}–${MAX_OWNER_PIN_LENGTH} characters.`
      );
      return;
    }

    setIsSavingAccount(true);
    try {
      if (wantsFreshTree) {
        const newTreeId = generateTreeSlug(cleanName);
        await storageService.claimTree(newTreeId, {
          ownerName: cleanName,
          pin: cleanPin,
          config: { ...DEFAULT_TREE_CONFIG },
          ornaments: generateDefaultOrnaments('fraser'),
        });
        // switch only after the server accepted it, so a failure never strands the user
        try {
          localStorage.setItem(STORAGE_KEYS.ACTIVE_TREE_ID, newTreeId);
          const url = new URL(window.location.href);
          url.searchParams.set('tree', newTreeId);
          url.searchParams.delete('mode');
          url.searchParams.delete('owner');
          window.history.replaceState({}, '', url.toString());
        } catch {
          // ignore URL update error
        }
        setIsAccountModalOpen(false);
        setStartFreshTree(false);
        setUnlockedMessages([]);
        setSealedEnvelopes([]);
        setOpenedMessage(null);
        setIsGalleryOpen(false);
        // reloads the new tree; the saved session token signs the owner in
        setActiveTreeId(newTreeId);
        showToast(`Tree claimed & PIN-protected for ${cleanName}!`);
        return;
      }

      if (!isOwnerAuthenticated) {
        const res = await storageService.claimTree(activeTreeId, {
          ownerName: cleanName,
          pin: cleanPin,
          config: configRef.current,
          ornaments: ornamentsRef.current,
        });
        setOwnerToken(res.token);
        setIsOwnerAuthenticated(true);
        setOwnerProfile(res.ownerProfile);
        setTreeExistsInCloud(true);
        setIsAccountModalOpen(false);
        showToast(`Tree claimed & PIN-protected for ${cleanName}!`);
        return;
      }

      const res = await storageService.updateOwnerProfile(activeTreeId, ownerToken, {
        ownerName: cleanName,
        newPin: cleanPin || null,
      });
      if (res?.token) setOwnerToken(res.token);
      setOwnerProfile((prev) => ({
        ...(prev || { id: activeTreeId, hasPin: true }),
        name: cleanName,
      }));
      setIsAccountModalOpen(false);
      showToast(cleanPin ? 'Owner profile & PIN updated.' : 'Owner profile saved.');
    } catch (err) {
      console.error('Account save failed:', err);
      if (err?.message === 'NOT_OWNER') {
        handleOwnerSessionExpired();
      } else if (err?.message === 'TREE_ALREADY_CLAIMED') {
        showToast(describeStorageError(err));
        setIsAccountModalOpen(false);
        loadTreeFromCloud();
      } else {
        showToast(
          describeStorageError(
            err,
            'Could not save your owner profile—please check your connection.'
          )
        );
      }
    } finally {
      setIsSavingAccount(false);
    }
  };

  const handleVerifyOwnerLogin = async (e) => {
    e.preventDefault();
    if (!loginPinInput.trim()) return;
    setIsVerifyingPin(true);
    setLoginError('');
    try {
      const res = await storageService.verifyOwnerPin(activeTreeId, loginPinInput);
      if (res.ok) {
        setIsOwnerAuthenticated(true);
        setOwnerToken(res.token);
        if (res.ownerProfile) setOwnerProfile(res.ownerProfile);
        setIsOwnerLoginModalOpen(false);
        setLoginPinInput('');
        showToast('Owner PIN verified! Full studio & envelope controls unlocked.');
      } else if (res.reason === 'no_owner') {
        setIsOwnerLoginModalOpen(false);
        handleOpenAccountModal();
        showToast('No PIN set on this tree yet—claim it as Owner first!');
      } else if (res.reason === 'locked') {
        const mins = Math.max(1, Math.ceil((res.retryAfterSec || 900) / 60));
        setLoginError(
          `Too many incorrect attempts. Please try again in about ${mins} minute${mins === 1 ? '' : 's'}.`
        );
      } else {
        setLoginError('Incorrect Owner PIN. Visitors cannot access owner controls.');
      }
    } catch {
      setLoginError('Verification failed. Please check your connection.');
    } finally {
      setIsVerifyingPin(false);
    }
  };

  const handleOwnerLogout = useCallback(() => {
    storageService.logoutOwner(activeTreeId, ownerToken); // invalidates the token on the server
    storageService.saveOwnerToken(activeTreeId, '');
    setIsOwnerAuthenticated(false);
    setOwnerToken('');
    setUnlockedMessages([]);
    setOpenedMessage(null);
    setIsGalleryOpen(false);
    setActiveTab('ornaments');
    showToast('Signed out of Owner mode. You are now viewing as a Visitor.');
  }, [activeTreeId, ownerToken, showToast]);

  const handleCopyShareLink = useCallback(async () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tree', activeTreeId);
      url.searchParams.delete('mode');
      url.searchParams.delete('debug');
      if (activeOwnerDisplayName) {
        url.searchParams.set('owner', activeOwnerDisplayName);
      }
      const shareStr = url.toString();

      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareStr);
      } else {
        const tempInput = document.createElement('input');
        tempInput.value = shareStr;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      showToast('Visitor link copied! Friends can hang ornaments & seal letters.');
    } catch {
      showToast('Share link ready—copy the URL from your browser bar!');
    }
  }, [activeTreeId, activeOwnerDisplayName, showToast]);

  const handlePlaceOrnament = useCallback(
    (newOrnament) => {
      if (loadStatus !== 'ready') {
        showToast('Please wait for the tree to finish loading first.');
        return;
      }
      const updated = [...ornamentsRef.current, newOrnament];
      ornamentsRef.current = updated;
      setOrnaments(updated);
      storageService
        .addOrnament(activeTreeId, newOrnament, updated)
        .catch((err) => {
          console.error('Ornament save failed:', err);
          const rolledBack = ornamentsRef.current.filter((o) => o.id !== newOrnament.id);
          ornamentsRef.current = rolledBack;
          setOrnaments(rolledBack);
          showToast(
            describeStorageError(err, 'Could not save that ornament—please check your connection.')
          );
        });
    },
    [activeTreeId, loadStatus, showToast]
  );

  const handleRemoveOrnament = useCallback(
    (ornamentId) => {
      if (loadStatus !== 'ready') return;
      if (!isOwnerAuthenticated) {
        showToast('Visitors can hang new ornaments, while only the Tree Owner can remove them.');
        return;
      }
      const target = ornamentsRef.current.find((item) => item.id === ornamentId);
      if (!target) return;
      const updated = ornamentsRef.current.filter((item) => item.id !== ornamentId);
      ornamentsRef.current = updated;
      setOrnaments(updated);
      storageService
        .removeOrnament(activeTreeId, ownerToken, ornamentId, updated)
        .catch((err) => {
          if (!ornamentsRef.current.some((o) => o.id === target.id)) {
            const restored = [...ornamentsRef.current, target];
            ornamentsRef.current = restored;
            setOrnaments(restored);
          }
          reportOwnerActionError(err, 'Could not remove that ornament—please check your connection.');
        });
    },
    [activeTreeId, isOwnerAuthenticated, ownerToken, loadStatus, showToast, reportOwnerActionError]
  );

  const handleAutoDecorate = useCallback(() => {
    if (loadStatus !== 'ready' || !isOwnerAuthenticated) return;
    const previous = ornamentsRef.current;
    const generated = generateDefaultOrnaments(config.treeStyle);
    ornamentsRef.current = generated;
    setOrnaments(generated);
    storageService
      .replaceOrnaments(activeTreeId, ownerToken, generated)
      .then(() => showToast('Tree decorated with festive baubles & winterberries!'))
      .catch((err) => {
        ornamentsRef.current = previous;
        setOrnaments(previous);
        reportOwnerActionError(err, 'Could not save the decorations—please check your connection.');
      });
  }, [activeTreeId, config.treeStyle, isOwnerAuthenticated, ownerToken, loadStatus, showToast, reportOwnerActionError]);

  const handleClearOrnaments = useCallback(() => {
    if (loadStatus !== 'ready' || !isOwnerAuthenticated) return;
    const previous = ornamentsRef.current;
    ornamentsRef.current = [];
    setOrnaments([]);
    storageService
      .replaceOrnaments(activeTreeId, ownerToken, [])
      .then(() => showToast('Cleared all ornaments from the tree.'))
      .catch((err) => {
        ornamentsRef.current = previous;
        setOrnaments(previous);
        reportOwnerActionError(err, 'Could not clear the ornaments—please check your connection.');
      });
  }, [activeTreeId, isOwnerAuthenticated, ownerToken, loadStatus, showToast, reportOwnerActionError]);

  const cuttableSec =
    sourceDurationSec ??
    (selectedSong?.provider === 'youtube' ? 0 : ASSUMED_PREVIEW_SECONDS);
  const maxClipStart = Math.max(0, cuttableSec - clipDurationSec);
  const effectiveStartSec = cuttableSec
    ? Math.min(clipStartSec, maxClipStart)
    : clipStartSec;

  const chooseSong = (song, startSec, durationSec) => {
    setSelectedSong(song);
    setSourceDurationSec(null);
    setClipStartSec(startSec);
    setClipDurationSec(durationSec);
    setSongQuery('');
    setIsSongDropdownOpen(false);
  };

  const handleSelectCuratedSong = (song) => {
    chooseSong(song, 0, DEFAULT_PREVIEW_CLIP_SECONDS);
  };

  const handleApplyPastedUrl = (parsed) => {
    if (!parsed) return;
    chooseSong(
      parsed,
      parsed.defaultStartSec || 0,
      parsed.provider === 'youtube' ? MAX_CLIP_SECONDS : DEFAULT_PREVIEW_CLIP_SECONDS
    );
  };

  const handleUseCustomTypedSong = () => {
    const raw = songQuery.trim();
    if (!raw) return;
    const parsedUrl = parseSongUrl(raw);
    if (parsedUrl) {
      handleApplyPastedUrl(parsedUrl);
      return;
    }
    const parts = raw.split(' - ');
    chooseSong(
      {
        id: `custom-song-${Date.now()}`,
        provider: 'custom',
        title: parts[0].trim(),
        artist: parts[1] ? parts.slice(1).join(' - ').trim() : UNKNOWN_ARTIST,
        genre: 'Custom',
        durationSec: 0,
      },
      0,
      DEFAULT_PREVIEW_CLIP_SECONDS
    );
  };

  // The player reports what it actually loaded, so the sliders match it
  const handleClipSource = useCallback(({ durationSec, previewUrl, title, artist }) => {
    setSourceDurationSec(durationSec);
    setSelectedSong((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      if (previewUrl) next.previewUrl = previewUrl;
      if (prev.provider === 'youtube') {
        if (title) next.title = title;
        if (artist) next.artist = artist;
        if (durationSec) next.durationSec = durationSec;
      }
      return next;
    });
  }, []);

  const handleChangeClipDuration = (nextDur) => {
    setClipDurationSec(Math.min(MAX_CLIP_SECONDS, Math.max(MIN_CLIP_SECONDS, nextDur)));
  };

  const handleChangeClipStart = (nextStart) => {
    setClipStartSec(Math.min(maxClipStart, Math.max(0, nextStart)));
  };

  const handlePhotoFilesSelected = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    const remainingSlots = MAX_PHOTOS_PER_LETTER - attachedPhotos.length;
    if (remainingSlots <= 0) {
      showToast(`You can attach up to ${MAX_PHOTOS_PER_LETTER} photos per letter.`);
      e.target.value = '';
      return;
    }

    const imageFiles = files
      .filter((f) => f.type && f.type.startsWith('image/'))
      .slice(0, remainingSlots);

    if (!imageFiles.length) {
      e.target.value = '';
      return;
    }

    setIsProcessingPhotos(true);
    try {
      const compressed = await Promise.all(
        imageFiles.map((file) => compressImageFile(file))
      );
      setAttachedPhotos((prev) =>
        [...prev, ...compressed].slice(0, MAX_PHOTOS_PER_LETTER)
      );
    } catch (err) {
      console.error('Photo attachment error:', err);
      showToast('Could not process one of the photos. Try another image.');
    } finally {
      setIsProcessingPhotos(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachedPhoto = (photoId) => {
    setAttachedPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const handleSubmitVisitorMessage = async (e) => {
    e.preventDefault();
    if (!senderName.trim() || !messageBody.trim()) return;
    if (loadStatus !== 'ready') {
      showToast('Tree is still loading—please try again in a moment.');
      return;
    }
    setIsSubmittingMsg(true);

    try {
      let baseSong = selectedSong;
      if (!baseSong && songQuery.trim()) {
        const parsedUrl = parseSongUrl(songQuery.trim());
        if (parsedUrl) {
          baseSong = parsedUrl;
        } else {
          const exactMatch = filteredSongs.find(
            (s) => s.title.toLowerCase() === songQuery.trim().toLowerCase()
          );
          baseSong = exactMatch || {
            id: `custom-song-${Date.now()}`,
            provider: 'custom',
            title: songQuery.trim(),
            artist: UNKNOWN_ARTIST,
            durationSec: 0,
          };
        }
      }

      const finalSong = baseSong
        ? {
            ...baseSong,
            startSec: selectedSong ? effectiveStartSec : baseSong.defaultStartSec || 0,
            clipDuration: Math.min(MAX_CLIP_SECONDS, clipDurationSec),
            clipSource: baseSong.provider === 'youtube' ? 'youtube' : 'preview',
          }
        : null;

      const newShell = await storageService.addMessage(activeTreeId, {
        senderName,
        content: messageBody,
        envelopeStyle: selectedEnvelope,
        song: finalSong,
        photos: attachedPhotos,
      });

      setSealedEnvelopes((prev) => [newShell, ...prev]);
      setSenderName('');
      setMessageBody('');
      setAttachedPhotos([]);
      setSelectedSong(null);
      setSourceDurationSec(null);
      setSongQuery('');
      setIsComposerOpen(false);
      showToast('Your sealed envelope, photos & song have been hung on the tree until Christmas!');
    } catch (err) {
      console.error('Seal envelope failed:', err);
      showToast(
        describeStorageError(
          err,
          'Could not save envelope—please check your internet connection.'
        )
      );
    } finally {
      setIsSubmittingMsg(false);
    }
  };

  const handleEnvelopeClick = async (envelopeShell) => {
    if (!isOwnerAuthenticated || !ownerToken) {
      setIsOwnerLoginModalOpen(true);
      return;
    }
    if (!isUnlocked) {
      setLockedNoticeOpen(true);
      return;
    }

    const existingFull = unlockedMessages.find((m) => m.id === envelopeShell.id);
    if (existingFull) {
      setOpenedMessage(existingFull);
      return;
    }

    try {
      setIsFetchingUnlocked(true);
      const fullMsgs = await storageService.fetchUnlockedMessagesForOwner(
        activeTreeId,
        ownerToken
      );
      setUnlockedMessages(fullMsgs);
      const match = fullMsgs.find((m) => m.id === envelopeShell.id);
      if (match) {
        setOpenedMessage(match);
      } else {
        showToast('Could not locate letter details.');
      }
    } catch (err) {
      if (err?.message === 'LOCKED_UNTIL_DEC_25') {
        if (isLocalPreviewOverride && IS_CLOUD_ENABLED) {
          showToast(
            'Supabase server time is before Dec 25—use local/offline storage to preview unlocked letters early.'
          );
        } else {
          setLockedNoticeOpen(true);
        }
      } else if (err?.message === 'NOT_OWNER') {
        handleOwnerSessionExpired();
      } else {
        showToast('Could not open the envelope—please check your connection.');
      }
    } finally {
      setIsFetchingUnlocked(false);
    }
  };

  return (
    <div className="relative w-screen h-screen h-[100dvh] overflow-hidden bg-[#120d0a] text-amber-50 select-none font-sans text-left">
      <div className="absolute inset-0">
        {loadStatus === 'ready' && (
          <ThreeChristmasViewport
            config={config}
            ornaments={ornaments}
            activeOrnamentTool={
              (!isOwnerAuthenticated || activeTab === 'ornaments')
                ? activeOrnamentTool
                : null
            }
            canRemoveOrnaments={isOwnerAuthenticated}
            onPlaceOrnament={handlePlaceOrnament}
            onRemoveOrnament={handleRemoveOrnament}
          />
        )}
      </div>

      {loadStatus !== 'ready' && (
        <div className="fixed inset-0 z-50 bg-[#120d0a]/90 backdrop-blur-xl flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#1c130e] border border-amber-300/25 p-6 text-center shadow-2xl">
            {loadStatus === 'loading' ? (
              <>
                <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-300/30 mx-auto flex items-center justify-center text-amber-300 animate-pulse mb-5">
                  <TreePine className="w-6 h-6" />
                </div>
                <div className="text-lg font-bold text-amber-100 leading-tight mb-1">
                  Loading Christmas Tree...
                </div>
                <p className="text-sm text-amber-200/80 leading-snug mt-1">
                  Syncing tree decorations & sealed envelopes safely.
                </p>
              </>
            ) : (
              <>
                <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/30 mx-auto flex items-center justify-center text-rose-300">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-amber-100">
                  Connection Interrupted
                </div>
                <p className="text-xs text-amber-200/75 leading-relaxed">
                  {loadErrorMessage ||
                    'Could not load this tree from the server. Editing is paused so existing ornaments are never overwritten.'}
                </p>
                <button
                  type="button"
                  onClick={loadTreeFromCloud}
                  className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1c130e] text-xs font-bold shadow-lg"
                >
                  Retry Connection
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="absolute top-0 left-0 right-0 z-20 p-2.5 sm:p-4 flex flex-col gap-2 pointer-events-none">
        <header className="w-full flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto">
            <div className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl bg-[#1c130e]/85 backdrop-blur-xl border border-amber-200/15 shadow-2xl flex items-center gap-2">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-[#1c130e] shadow-md shrink-0">
                <TreePine className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <h1 className="text-xs sm:text-sm font-bold tracking-wide text-amber-100 leading-tight truncate max-w-[130px] sm:max-w-[190px]">
                {SITE_TEXTS.brandTitle}
              </h1>
            </div>

            <button
              type="button"
              onClick={handleOpenAccountModal}
              className={`px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl backdrop-blur-xl border shadow-2xl flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold transition-all ${
                isOwnerAuthenticated && ownerProfile
                  ? 'bg-[#1c130e]/82 hover:bg-[#2b1d15] border-amber-300/25 text-amber-100'
                  : 'bg-gradient-to-r from-amber-500/90 to-amber-600/90 hover:from-amber-400 hover:to-amber-500 border-amber-200/40 text-[#1c130e]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[130px] sm:max-w-[160px]">
                {isOwnerAuthenticated && ownerProfile
                  ? `${ownerProfile.name}’s Settings`
                  : SITE_TEXTS.createTreeButton}
              </span>
            </button>

            {isOwnerAuthenticated && (
              <div className="p-0.5 sm:p-1 rounded-2xl bg-[#1c130e]/82 backdrop-blur-xl border border-amber-200/15 shadow-2xl flex items-center">
                <button
                  type="button"
                  onClick={() => updateConfig({ environmentMode: 'indoor' })}
                  className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-all ${
                    config.environmentMode === 'indoor'
                      ? 'bg-gradient-to-r from-amber-500/90 to-amber-600/90 text-[#1a110b] shadow'
                      : 'text-amber-100/75 hover:text-amber-100'
                  }`}
                >
                  <Home className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Indoor</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig({ environmentMode: 'outdoor' })}
                  className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold flex items-center gap-1 sm:gap-1.5 transition-all ${
                    config.environmentMode === 'outdoor'
                      ? 'bg-gradient-to-r from-sky-400/90 to-blue-500/90 text-slate-950 shadow'
                      : 'text-amber-100/75 hover:text-amber-100'
                  }`}
                >
                  <Trees className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  <span>Outdoor</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto">
            {isOwnerAuthenticated ? (
              <div className="p-0.5 sm:p-1 rounded-2xl bg-[#1c130e]/85 backdrop-blur-xl border border-emerald-400/30 shadow-2xl flex items-center gap-1">
                <span className="px-2.5 py-1 rounded-xl bg-emerald-700/60 text-emerald-100 text-[11px] font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                  <span>Owner</span>
                </span>
                <button
                  type="button"
                  onClick={handleOwnerLogout}
                  title="Exit Owner Mode"
                  className="px-2 py-1 rounded-xl hover:bg-white/10 text-amber-200/80 text-[11px] font-semibold flex items-center gap-1"
                >
                  <LogOut className="w-3 h-3" />
                  <span className="hidden sm:inline">Lock</span>
                </button>
              </div>
            ) : (
              <div className="p-0.5 sm:p-1 rounded-2xl bg-[#1c130e]/82 backdrop-blur-xl border border-amber-200/15 shadow-2xl flex items-center gap-1">
                <span className="px-2.5 py-1 rounded-xl bg-[#175934] text-amber-50 text-[11px] font-semibold">
                  {SITE_TEXTS.visitorModeLabel}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!ownerProfile?.hasPin) {
                      handleOpenAccountModal();
                      return;
                    }
                    setLoginPinInput('');
                    setLoginError('');
                    setIsOwnerLoginModalOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-xl hover:bg-white/10 text-amber-200 text-[11px] font-semibold flex items-center gap-1 transition-all"
                >
                  <KeyRound className="w-3 h-3 text-amber-300" />
                  <span>{SITE_TEXTS.ownerModeLabel}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleCopyShareLink}
              title="Copy shareable visitor link"
              className="p-2 sm:p-2.5 rounded-2xl bg-[#1c130e]/82 hover:bg-[#2a1d15] backdrop-blur-xl border border-amber-200/15 text-amber-200 shadow-xl transition-all"
            >
              <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {isOwnerAuthenticated ? (
              <button
                type="button"
                onClick={() => setIsGalleryOpen(true)}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl bg-gradient-to-r from-[#9e192f] to-[#7a1022] hover:from-[#b51d36] hover:to-[#8f1429] border border-amber-300/30 text-amber-50 text-[11px] sm:text-xs font-semibold shadow-xl flex items-center gap-1.5 transition-all"
              >
                <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                <span>{SITE_TEXTS.envelopesButton}</span>
                <span className="px-1.5 py-0.2 rounded-full bg-amber-300 text-[#2b090f] text-[10px] font-bold">
                  {sealedEnvelopes.length}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsComposerOpen(true)}
                className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl bg-gradient-to-r from-[#9e192f] to-[#7a1022] hover:from-[#b51d36] hover:to-[#8f1429] border border-amber-300/30 text-amber-50 text-[11px] sm:text-xs font-semibold shadow-xl flex items-center gap-1.5 transition-all"
              >
                <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-300" />
                <span>{SITE_TEXTS.writeLetterButton}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsPanelOpen((prev) => !prev)}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl bg-[#1c130e]/85 hover:bg-[#2b1e16] backdrop-blur-xl border border-amber-200/20 text-amber-100 text-[11px] sm:text-xs font-semibold shadow-xl flex items-center gap-1.5 transition-all"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
              <span>
                {isPanelOpen
                  ? 'Hide Studio'
                  : isOwnerAuthenticated
                  ? 'Customize'
                  : 'Ornaments'}
              </span>
            </button>
          </div>
        </header>

        <div className="flex items-start justify-start pointer-events-none">
          <div className="px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-2xl bg-[#1a110c]/78 backdrop-blur-xl border border-amber-200/15 shadow-xl pointer-events-auto max-w-full sm:max-w-sm text-left">
            <div className="text-xs sm:text-base font-serif font-bold text-amber-100 tracking-wide">
              {computedTreeHeadline}
            </div>
            {SITE_TEXTS.visitorBanner && (
              <p className="text-[10px] sm:text-[11px] text-amber-200/75 mt-0.5 leading-snug">
                {SITE_TEXTS.visitorBanner}
              </p>
            )}
          </div>
        </div>
      </div>

      <aside
        className={`fixed md:absolute inset-x-0 bottom-0 md:inset-x-auto md:top-28 lg:top-20 md:right-4 md:bottom-16 z-30 md:z-20 h-[48dvh] max-h-[430px] md:h-auto md:max-h-none w-full md:w-[355px] transition-all duration-300 ease-out flex flex-col text-left ${
          isPanelOpen
            ? 'translate-y-0 md:translate-x-0 opacity-100 pointer-events-auto'
            : 'translate-y-full md:translate-y-0 md:translate-x-[110%] opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex-1 min-h-0 rounded-t-3xl md:rounded-3xl bg-[#1a120d]/92 md:bg-[#1a120d]/86 backdrop-blur-2xl border-t md:border border-amber-200/20 md:border-amber-200/15 shadow-[0_-12px_40px_rgba(0,0,0,0.65)] md:shadow-[0_20px_60px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden">
          <div className="md:hidden pt-2 pb-0.5 flex justify-center">
            <div className="w-10 h-1 rounded-full bg-amber-200/25" />
          </div>

          <div className="px-4 py-2.5 md:py-3.5 border-b border-amber-200/10 flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-bold text-amber-100 flex items-center gap-2">
              <Heart className="w-4 h-4 text-rose-400 fill-rose-400/35" />
              <span>
                {isOwnerAuthenticated
                  ? SITE_TEXTS.studioTitle
                  : 'Hang an Ornament'}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setIsPanelOpen(false)}
              className="p-1.5 rounded-xl hover:bg-white/10 text-amber-200/70 hover:text-amber-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isOwnerAuthenticated && (
            <div className="grid grid-cols-4 gap-1 p-2 bg-black/25 border-b border-amber-200/10">
              {[
                { id: 'tree', label: 'Tree & Top', icon: TreePine },
                { id: 'lights', label: 'Lights', icon: Lightbulb },
                { id: 'ornaments', label: 'Decorate', icon: Heart },
                { id: 'gifts', label: 'Gifts', icon: Gift },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-2 px-1 rounded-xl flex flex-col items-center gap-1 text-[11px] font-semibold transition-all ${
                      active
                        ? 'bg-gradient-to-b from-amber-500/25 to-amber-600/15 text-amber-200 border border-amber-400/35 shadow-inner'
                        : 'text-amber-100/60 hover:text-amber-100 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {isOwnerAuthenticated && activeTab === 'tree' && (
              <>
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-200/80">
                      Tree Species (5 Styles)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {TREE_STYLES.map((style) => {
                      const selected = config.treeStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => updateConfig({ treeStyle: style.id })}
                          className={`p-2 rounded-2xl border text-left transition-all flex flex-col gap-2 ${
                            selected
                              ? 'bg-amber-500/20 border-amber-400 shadow-lg'
                              : 'bg-white/[0.03] border-amber-200/10 hover:border-amber-200/30 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="w-full aspect-square rounded-xl overflow-hidden bg-black/40 border border-white/5">
                            <ThumbnailArtwork
                              category="tree"
                              id={style.id}
                              thumbnailUrl={style.thumbnailUrl}
                            />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-amber-100 leading-tight">
                              {style.name}
                            </div>
                            <div className="text-[10px] text-amber-200/60 leading-tight mt-0.5">
                              {style.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-amber-200/10">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-200/80 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-amber-400" />
                      Tree Toppers (5 Options)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {TOPPER_STYLES.map((topper) => {
                      const selected = config.topperStyle === topper.id;
                      return (
                        <button
                          key={topper.id}
                          type="button"
                          onClick={() => updateConfig({ topperStyle: topper.id })}
                          className={`p-2 rounded-2xl border text-left transition-all flex flex-col gap-2 ${
                            selected
                              ? 'bg-amber-500/20 border-amber-400 shadow-lg'
                              : 'bg-white/[0.03] border-amber-200/10 hover:border-amber-200/30 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="w-full aspect-square rounded-xl overflow-hidden bg-black/40 border border-white/5">
                            <ThumbnailArtwork
                              category="topper"
                              id={topper.id}
                              thumbnailUrl={topper.thumbnailUrl}
                            />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-amber-100 leading-tight">
                              {topper.name}
                            </div>
                            <div className="text-[10px] text-amber-200/60 leading-tight mt-0.5">
                              {topper.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {isOwnerAuthenticated && activeTab === 'lights' && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-amber-200/10 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-amber-100">
                      When the Stars Came Down
                    </div>
                    <div className="text-[11px] text-amber-200/60">
                      Little stars left glowing through the longest night
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig({ lightsEnabled: !config.lightsEnabled })
                    }
                    className={`w-12 h-6 rounded-full p-0.5 transition-colors ${
                      config.lightsEnabled ? 'bg-amber-500' : 'bg-white/15'
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        config.lightsEnabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-amber-200/80 mb-2">
                    Bulb Color Palette
                  </span>
                  <div className="space-y-2">
                    {[
                      {
                        id: 'white',
                        name: 'Ivory Pearl',
                        desc: 'An understated ivory-white radiance',
                        dots: ['#fff9eb', '#fff2d1', '#ffffff'],
                      },
                      {
                        id: 'yellow',
                        name: 'Marigold',
                        desc: 'A rich golden hue for the Christmas season',
                        dots: ['#ffbe3b', '#ff9e1b', '#ffd666'],
                      },
                      {
                        id: 'multicolor',
                        name: 'Jingle Bells',
                        desc: 'Ruby, emerald, sapphire & gold',
                        dots: ['#ff2a4b', '#22d46b', '#2e8bff', '#ffbe3b'],
                      },
                    ].map((c) => {
                      const selected = config.lightColor === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() =>
                            updateConfig({ lightColor: c.id, lightsEnabled: true })
                          }
                          className={`w-full p-3 rounded-2xl border text-left flex items-center justify-between transition-all ${
                            selected
                              ? 'bg-amber-500/20 border-amber-400 shadow'
                              : 'bg-white/[0.03] border-amber-200/10 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-amber-100">
                              {c.name}
                            </div>
                            <div className="text-[11px] text-amber-200/60">
                              {c.desc}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {c.dots.map((hex, i) => (
                              <span
                                key={i}
                                className="w-3.5 h-3.5 rounded-full shadow"
                                style={{
                                  backgroundColor: hex,
                                  boxShadow: `0 0 8px ${hex}`,
                                }}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-bold uppercase tracking-wider text-amber-200/80 mb-2">
                    Twinkle & Shine
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      {
                        id: 'twinkle',
                        name: 'Jingle All Night',
                        desc: 'A ittle sparkle in every corner of Christmas',
                      },
                      {
                        id: 'steady',
                        name: 'The Longest Evening',
                        desc: 'An uninterrupted glow to carry the Christmas spirit through the night',
                      },
                    ].map((m) => {
                      const selected = config.lightMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            updateConfig({ lightMode: m.id, lightsEnabled: true })
                          }
                          className={`p-3 rounded-2xl border text-left transition-all ${
                            selected
                              ? 'bg-amber-500/20 border-amber-400 shadow'
                              : 'bg-white/[0.03] border-amber-200/10 hover:bg-white/[0.06]'
                          }`}
                        >
                          <div className="text-xs font-bold text-amber-100 leading-none">
                            {m.name}
                          </div>
                          <div className="text-[10px] text-amber-200/60 leading-tight mt-1.5">
                            {m.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {(!isOwnerAuthenticated || activeTab === 'ornaments') && (
              <div className="space-y-4">
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/25 text-[11px] text-amber-100/90 leading-relaxed">
                  Select a bauble or berry pick below, then{' '}
                  <strong className="text-amber-300">
                    click or tap anywhere on the tree
                  </strong>{' '}
                  to hang it.
                  {isOwnerAuthenticated
                    ? ' Click any placed ornament to remove it.'
                    : ' Existing ornaments stay safely pinned by the owner.'}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {ORNAMENT_TYPES.map((orn) => {
                    const selected = activeOrnamentTool === orn.id;
                    return (
                      <button
                        key={orn.id}
                        type="button"
                        onClick={() => setActiveOrnamentTool(orn.id)}
                        className={`p-2 rounded-2xl border text-left transition-all flex flex-col gap-2 ${
                          selected
                            ? 'bg-amber-500/20 border-amber-400 shadow-lg'
                            : 'bg-white/[0.03] border-amber-200/10 hover:border-amber-200/30 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="w-full aspect-square rounded-xl overflow-hidden bg-black/40 border border-white/5">
                          <ThumbnailArtwork
                            category="ornament"
                            id={orn.id}
                            thumbnailUrl={orn.thumbnailUrl}
                          />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-amber-100 leading-tight">
                            {orn.name}
                          </div>
                          <div className="text-[10px] text-amber-200/60 leading-tight mt-0.5">
                            {orn.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {isOwnerAuthenticated ? (
                  <div className="pt-2 border-t border-amber-200/10 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoDecorate}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-700/60 hover:bg-emerald-700/80 border border-emerald-400/30 text-xs font-semibold text-amber-50 flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Auto-Decorate</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClearOrnaments}
                      className="py-2.5 px-3 rounded-xl bg-white/5 hover:bg-rose-950/60 border border-amber-200/15 text-xs font-semibold text-amber-200/80 hover:text-rose-200 flex items-center justify-center gap-1.5 transition-all"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsComposerOpen(true)}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#9e192f] to-[#7a1022] hover:from-[#b51d36] hover:to-[#8f1429] border border-amber-300/30 text-xs font-bold text-amber-50 flex items-center justify-center gap-1.5 shadow-lg transition-all"
                  >
                    <Mail className="w-3.5 h-3.5 text-amber-300" />
                    <span>Seal a Christmas Letter</span>
                  </button>
                )}
              </div>
            )}

            {isOwnerAuthenticated && activeTab === 'gifts' && (
              <div className="space-y-3">
                <span className="block text-xs font-bold uppercase tracking-wider text-amber-200/80">
                  Under-Tree Gift Placement (3 Layouts)
                </span>
                <p className="text-[11px] text-amber-200/65">
                  Choose how presents are arranged around the base of your tree:
                </p>
                <div className="space-y-2.5">
                  {GIFT_LAYOUT_OPTIONS.map((layout) => {
                    const active = config.giftLayout === layout.id;
                    return (
                      <button
                        key={layout.id}
                        type="button"
                        onClick={() => updateConfig({ giftLayout: layout.id })}
                        className={`w-full p-2.5 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 shadow-lg'
                            : 'bg-white/[0.03] border-amber-200/10 hover:bg-white/[0.06]'
                        }`}
                      >
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-black/40 shrink-0 border border-white/5">
                          <ThumbnailArtwork
                            category="giftLayout"
                            id={layout.id}
                            thumbnailUrl={layout.thumbnailUrl}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-amber-100">
                            {layout.name}
                          </div>
                          <div className="text-[11px] text-amber-200/60 mt-0.5 leading-snug">
                            {layout.subtitle}
                          </div>
                        </div>
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center border shrink-0 ${
                            active
                              ? 'bg-amber-400 border-amber-300 text-[#1c130e]'
                              : 'border-amber-200/25 text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 stroke-[3]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-auto">
          {!isOwnerAuthenticated && (
            <button
              type="button"
              onClick={() => setIsComposerOpen(true)}
              className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-[#8f162a]/90 hover:bg-[#a81b33] border border-amber-300/35 text-amber-50 shadow-lg flex items-center gap-1.5 transition-all"
            >
              <Plus className="w-3.5 h-3.5 text-amber-300" />
              <span>Leave an Envelope</span>
            </button>
          )}

          {SITE_TEXTS.interactionHint && (
            <span className="hidden xl:inline-block px-3 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-[11px] text-amber-100/70">
              {SITE_TEXTS.interactionHint}
            </span>
          )}
        </div>

        {!isPanelOpen && (
          <button
            type="button"
            onClick={() => setIsPanelOpen(true)}
            className="md:hidden pointer-events-auto px-3.5 py-2 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-[#1c130e] text-xs font-bold shadow-xl flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{isOwnerAuthenticated ? 'Customize' : 'Ornaments'}</span>
          </button>
        )}
      </div>

      {toastMessage && (
        <div className="fixed bottom-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-[#241811]/95 border border-amber-300/35 text-amber-100 text-xs font-semibold shadow-2xl flex items-center gap-2 backdrop-blur-xl">
          <Heart className="w-4 h-4 text-rose-400 fill-rose-400/35 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {isOwnerLoginModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#1c130e] border border-amber-300/25 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-amber-200/10 flex items-center justify-between bg-gradient-to-r from-[#3b1c0e] to-[#1c130e]">
              <div className="flex items-start gap-3">
                <KeyRound className="w-6 h-6 text-amber-300 mt-1 shrink-0" />
                <div className="flex flex-col justify-center">
                  <h2 className="text-lg font-bold text-amber-100 leading-none mb-0.5">
                    {SITE_TEXTS.ownerLoginTitle}
                  </h2>
                  <p className="text-xs text-amber-200/80 leading-snug">
                    {SITE_TEXTS.ownerLoginSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsOwnerLoginModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-amber-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyOwnerLogin} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-amber-200/85 mb-1.5">
                  Owner Secret PIN
                </label>
                <input
                  type="password"
                  required
                  autoFocus
                  value={loginPinInput}
                  onChange={(e) => setLoginPinInput(e.target.value)}
                  placeholder="Enter your Owner PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-amber-200/20 text-sm text-amber-50 placeholder-amber-200/35 focus:outline-none focus:border-amber-400"
                />
                {loginError && (
                  <p className="text-xs text-rose-300 mt-1.5">{loginError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isVerifyingPin}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 border border-amber-200/40 text-sm font-bold text-[#1c130e] shadow-xl flex items-center justify-center gap-2 transition-all disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {isVerifyingPin
                    ? 'Verifying PIN...'
                    : SITE_TEXTS.ownerLoginSubmit}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {isAccountModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#1c130e] border border-amber-300/25 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-amber-200/10 flex items-center justify-between bg-gradient-to-r from-[#3b1c0e] to-[#1c130e]">
              <div className="flex items-start gap-2.5">
                <UserPlus className="w-6 h-6 text-amber-300 mt-1 shrink-0" />
                <div className="flex flex-col justify-center">
                  <h2 className="text-lg font-bold text-amber-100 leading-none mb-0.5">
                    {isOwnerAuthenticated
                      ? SITE_TEXTS.accountModalEditTitle
                      : SITE_TEXTS.accountModalCreateTitle}
                  </h2>
                  <p className="text-xs text-amber-200/80 leading-snug mt-1">
                    {SITE_TEXTS.accountModalSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAccountModalOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-amber-200/70"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrUpdateAccount} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-amber-200/85 mb-1.5">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  autoFocus
                  value={accountNameInput}
                  onChange={(e) => setAccountNameInput(e.target.value)}
                  placeholder={SITE_TEXTS.accountNamePlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-amber-200/20 text-sm text-amber-50 placeholder-amber-200/35 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-amber-200/85 mb-1.5">
                  {isOwnerAuthenticated
                    ? 'Update Owner PIN (Optional)'
                    : 'Create Owner PIN (Required)'}
                </label>
                <input
                  type="password"
                  required={!isOwnerAuthenticated}
                  minLength={MIN_OWNER_PIN_LENGTH}
                  maxLength={MAX_OWNER_PIN_LENGTH}
                  autoComplete="new-password"
                  value={accountPinInput}
                  onChange={(e) => setAccountPinInput(e.target.value)}
                  placeholder={SITE_TEXTS.accountPinPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-amber-200/20 text-sm text-amber-50 placeholder-amber-200/35 focus:outline-none focus:border-amber-400"
                />
                <p className="text-xs text-amber-200/70 leading-snug mt-2 mb-4">
                  Only someone with this PIN can edit tree styles, remove ornaments, or open envelopes on December 25.
                </p>
              </div>

              {isOwnerAuthenticated && (
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-white/[0.04] border border-white/10 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={startFreshTree}
                    onChange={(e) => setStartFreshTree(e.target.checked)}
                    className="accent-amber-400 w-4 h-4"
                  />
                  <span className="text-xs text-amber-100/85">
                    Create a brand-new blank tree link for this name
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={isSavingAccount}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 border border-amber-200/40 text-sm font-bold text-[#1c130e] shadow-xl flex items-center justify-center gap-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isOwnerAuthenticated && !startFreshTree
                    ? SITE_TEXTS.accountSaveSubmit
                    : SITE_TEXTS.accountCreateSubmit}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {isComposerOpen && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[92vh] rounded-3xl bg-[#1f150f] border border-amber-200/20 shadow-2xl flex flex-col overflow-hidden text-left">
            <div className="px-6 py-4 bg-gradient-to-r from-[#751223] to-[#4a0b16] border-b border-amber-200/15 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0 text-left">
                <Mail className="w-5 h-5 text-amber-300 shrink-0" />
                <div className="min-w-0 text-left">
                  <h3 className="text-base font-bold text-amber-50 leading-snug">
                    {SITE_TEXTS.composerTitle}
                  </h3>
                  <p className="text-[11px] text-amber-200/80 leading-snug">
                    {SITE_TEXTS.composerSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-amber-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitVisitorMessage}
              className="p-6 space-y-4 overflow-y-auto"
            >
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200/80 mb-2">
                  1. Choose Outer Envelope Design
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {ENVELOPE_DESIGNS.map((env) => {
                    const isSelected = selectedEnvelope === env.id;
                    return (
                      <div key={env.id} className="space-y-1">
                        <SealedEnvelopeCard
                          envelopeStyleId={env.id}
                          isUnlocked={false}
                          selected={isSelected}
                          onClick={() => setSelectedEnvelope(env.id)}
                        />
                        <div
                          className={`text-[11px] font-medium text-center ${
                            isSelected ? 'text-amber-300 font-bold' : 'text-amber-200/70'
                          }`}
                        >
                          {env.name}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200/80 mb-1.5">
                  2. Your Name (Hidden until Dec 25)
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-amber-300/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={48}
                    placeholder={SITE_TEXTS.composerNamePlaceholder}
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-black/35 border border-amber-200/20 text-sm text-amber-50 placeholder:text-amber-200/35 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div className="relative">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-amber-200/80 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-amber-300" />
                    <span>3. Attach a Song (Max 30s)</span>
                  </label>
                  {selectedSong && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSong(null);
                        setSongQuery('');
                      }}
                      className="text-[11px] text-rose-300 hover:underline"
                    >
                      Remove song
                    </button>
                  )}
                </div>

                {selectedSong ? (
                  <div className="p-3.5 rounded-2xl bg-amber-500/12 border border-amber-400/35 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center text-amber-300 shrink-0 overflow-hidden">
                          {selectedSong.artworkUrl ? (
                            <img
                              src={selectedSong.artworkUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Disc3 className="w-5 h-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-amber-100 truncate">
                            {selectedSong.title}
                          </div>
                          <div className="text-[11px] text-amber-200/70 truncate">
                            {selectedSong.artist}
                            {selectedSong.genre ? ` • ${selectedSong.genre}` : ''}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                          selectedSong.provider === 'spotify'
                            ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/30'
                            : 'bg-amber-500/25 text-amber-200 border border-amber-400/30'
                        }`}
                      >
                        {selectedSong.provider === 'youtube'
                          ? 'YouTube'
                          : sourceDurationSec === 0
                          ? 'Link'
                          : 'Preview'}
                      </span>
                    </div>

                    <EmbeddedStudioSongPlayer
                      key={selectedSong.id}
                      song={{
                        ...selectedSong,
                        startSec: effectiveStartSec,
                        clipDuration: clipDurationSec,
                        clipSource: selectedSong.provider === 'youtube' ? 'youtube' : 'preview',
                      }}
                      compact={true}
                      onClipSource={handleClipSource}
                    />

                    {cuttableSec === 0 && (
                      <p className="text-[11px] text-amber-200/75 leading-snug">
                        {sourceDurationSec === null
                          ? 'Loading video length...'
                          : selectedSong.provider === 'spotify'
                          ? 'This song can’t be cut here. Search it by name, or paste a YouTube link.'
                          : 'No clip to cut for this selection.'}
                      </p>
                    )}

                    {cuttableSec > 0 && (
                    <div className="pt-2 border-t border-amber-200/15 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1 text-amber-200/80 font-medium">
                          <Clock className="w-3 h-3 text-amber-300" />
                          <span>Choose Clip Window</span>
                        </span>
                        <span className="font-mono font-bold text-amber-300">
                          {formatSeconds(effectiveStartSec)} –{' '}
                          {formatSeconds(effectiveStartSec + clipDurationSec)} ({clipDurationSec}s)
                        </span>
                      </div>

                      <div className="relative h-7 rounded-lg bg-black/40 border border-white/10 px-1.5 flex items-center gap-[2px] overflow-hidden">
                        {Array.from({ length: 44 }).map((_, barIdx) => {
                          const barTime = (barIdx / 44) * cuttableSec;
                          const inWindow =
                            barTime >= effectiveStartSec &&
                            barTime <= effectiveStartSec + clipDurationSec;
                          const hPct =
                            28 + Math.abs(Math.sin(barIdx * 1.9 + 0.5)) * 65;
                          return (
                            <div
                              key={barIdx}
                              className={`flex-1 rounded-full transition-colors ${
                                inWindow ? 'bg-amber-400' : 'bg-white/15'
                              }`}
                              style={{ height: `${hPct}%` }}
                            />
                          );
                        })}
                      </div>

                      <div>
                        <div className="flex justify-between text-[10px] text-amber-200/60 mb-1">
                          <span>Start at: {formatSeconds(effectiveStartSec)}</span>
                          <span>
                            {selectedSong.provider === 'youtube' ? 'Video' : 'Preview'} length:{' '}
                            {formatSeconds(cuttableSec)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={maxClipStart}
                          disabled={maxClipStart === 0}
                          value={effectiveStartSec}
                          onChange={(e) =>
                            handleChangeClipStart(Number(e.target.value))
                          }
                          className="w-full accent-amber-400 cursor-pointer h-1.5 bg-white/15 rounded-lg"
                        />
                      </div>

                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] text-amber-200/70">
                          Clip length (max 30s):
                        </span>
                        <div className="flex items-center gap-1">
                          {[10, 15, 20, 30].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => handleChangeClipDuration(sec)}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-all ${
                                clipDurationSec === sec
                                  ? 'bg-amber-400 text-[#1c130e]'
                                  : 'bg-white/10 text-amber-100/75 hover:bg-white/20'
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>
                      {selectedSong.provider !== 'youtube' && (
                        <p className="text-[10px] text-amber-200/60 leading-snug">
                          You are cutting inside a short preview. To pick any part of the full
                          song, remove it and paste a YouTube link.
                        </p>
                      )}
                    </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <div className="relative">
                      <Search className="w-4 h-4 text-amber-300/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder={SITE_TEXTS.composerSongPlaceholder}
                        value={songQuery}
                        onFocus={() => setIsSongDropdownOpen(true)}
                        onChange={(e) => {
                          const val = e.target.value;
                          const detected = parseSongUrl(val);
                          if (detected) {
                            handleApplyPastedUrl(detected);
                            return;
                          }
                          setSongQuery(val);
                          setIsSongDropdownOpen(true);
                        }}
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-black/40 border border-amber-200/20 text-sm text-amber-50 placeholder:text-amber-200/35 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    {isSongDropdownOpen && (
                      <div className="mt-1.5 max-h-48 overflow-y-auto rounded-2xl bg-[#160e0a] border border-amber-200/20 divide-y divide-white/5 shadow-xl">
                        <div className="px-3.5 py-2 bg-white/[0.02] text-[10px] text-amber-200/65 flex items-center gap-1.5">
                          <Link2 className="w-3 h-3 text-amber-300 shrink-0" />
                          <span>
                            Paste a <strong>YouTube</strong> link to cut the full song, or choose below:
                          </span>
                        </div>
                        {isSearchingSongs && (
                          <div className="px-3.5 py-2 text-[11px] text-amber-300/80">
                            Searching songs across all genres...
                          </div>
                        )}
                        {songSearchFailed && (
                          <div className="px-3.5 py-2 text-[11px] text-rose-300">
                            Song search is unavailable right now. Try again in a minute, or paste a
                            YouTube link.
                          </div>
                        )}
                        {songQuery.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={handleUseCustomTypedSong}
                            className="w-full px-3.5 py-2.5 text-left hover:bg-amber-500/15 flex items-center justify-between gap-2 transition-colors bg-amber-500/5"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-amber-200 truncate">
                                Use custom song: “{songQuery.trim()}”
                              </div>
                              <div className="text-[10px] text-amber-200/60">
                                Tip: type “Title - Artist” for a better match
                              </div>
                            </div>
                            <span className="text-[10px] font-bold text-amber-300 shrink-0">
                              + Select
                            </span>
                          </button>
                        )}
                        {filteredSongs.map((song) => (
                          <button
                            key={song.id}
                            type="button"
                            onClick={() => handleSelectCuratedSong(song)}
                            className="w-full px-3.5 py-2 text-left hover:bg-amber-500/15 flex items-center justify-between gap-2 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-amber-100 truncate flex items-center gap-1.5">
                                <span>{song.title}</span>
                              </div>
                              <div className="text-[10px] text-amber-200/60 truncate">
                                {song.artist}
                                {song.genre ? ` • ${song.genre}` : ''}
                                {song.durationSec ? ` • ${formatSeconds(song.durationSec)}` : ''}
                              </div>
                            </div>
                            <span className="text-[10px] font-bold text-amber-300 shrink-0">
                              + Select
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold uppercase tracking-wider text-amber-200/80 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-amber-300" />
                    <span>4. Attach Photos (Optional • Up to {MAX_PHOTOS_PER_LETTER})</span>
                  </label>
                  <span className="text-[11px] text-amber-200/60 font-mono">
                    {attachedPhotos.length}/{MAX_PHOTOS_PER_LETTER}
                  </span>
                </div>

                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handlePhotoFilesSelected}
                  className="hidden"
                />

                {attachedPhotos.length > 0 && (
                  <div className="grid grid-cols-4 gap-2 mb-2">
                    {attachedPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="relative aspect-square rounded-xl overflow-hidden border border-amber-300/35 bg-black/40 group"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachedPhoto(photo.id)}
                          title="Remove photo"
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 hover:bg-rose-600 text-white flex items-center justify-center shadow"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {attachedPhotos.length < MAX_PHOTOS_PER_LETTER && (
                  <button
                    type="button"
                    disabled={isProcessingPhotos}
                    onClick={() => photoInputRef.current?.click()}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-black/35 hover:bg-amber-500/10 border border-dashed border-amber-200/30 hover:border-amber-400/60 text-xs font-semibold text-amber-200/85 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                  >
                    <ImagePlus className="w-4 h-4 text-amber-300" />
                    <span>
                      {isProcessingPhotos
                        ? 'Preparing photos...'
                        : attachedPhotos.length > 0
                        ? 'Add More Photos'
                        : 'Upload Photos to Seal Inside Envelope'}
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-amber-200/80 mb-1.5">
                  5. Your Secret Christmas Note
                </label>
                <textarea
                  required
                  rows={3}
                  maxLength={800}
                  placeholder={SITE_TEXTS.composerMessagePlaceholder}
                  value={messageBody}
                  onChange={(e) => setMessageBody(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-black/35 border border-amber-200/20 text-sm text-amber-50 placeholder:text-amber-200/35 focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>

              <div className="pt-1 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-amber-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingMsg || isProcessingPhotos}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#a81b33] to-[#7a1022] hover:from-[#bf213c] hover:to-[#8f1429] border border-amber-300/35 text-xs font-bold text-amber-50 shadow-lg flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 text-amber-300" />
                  <span>{SITE_TEXTS.composerSubmitButton}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isGalleryOpen && isOwnerAuthenticated && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[86vh] rounded-3xl bg-[#1c130e] border border-amber-200/20 shadow-2xl flex flex-col overflow-hidden text-left">
            <div className="px-6 py-4 bg-gradient-to-r from-[#2c1c13] to-[#1c130e] border-b border-amber-200/15 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 text-left">
                <div className="w-10 h-10 rounded-2xl bg-[#8f162a] border border-amber-300/30 flex items-center justify-center text-amber-200 shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div className="min-w-0 text-left">
                  <h3 className="text-base font-bold text-amber-50 leading-snug">
                    {computedTreeHeadline} — Envelopes ({sealedEnvelopes.length})
                  </h3>
                  <p className="text-xs text-amber-200/70 leading-snug">
                    {isUnlocked
                      ? 'It’s Christmas! Click any envelope to fetch & reveal its sender, photos, song clip & note.'
                      : 'Senders, photos, attached songs & letters are withheld by the server until Christmas.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGalleryOpen(false)}
                className="p-2 rounded-xl hover:bg-white/10 text-amber-200 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!isUnlocked && (
              <div className="px-6 py-3 bg-amber-500/10 border-b border-amber-300/15 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-amber-200">
                  <Calendar className="w-4 h-4 text-amber-400" />
                  <span>Unlocks December 25, {year}:</span>
                </div>
                <div className="flex items-center gap-2 text-xs font-mono font-bold text-amber-300">
                  <span className="px-2 py-0.5 rounded bg-black/40">{countdown.days}d</span>
                  <span className="px-2 py-0.5 rounded bg-black/40">{countdown.hours}h</span>
                  <span className="px-2 py-0.5 rounded bg-black/40">{countdown.minutes}m</span>
                  <span className="px-2 py-0.5 rounded bg-black/40">{countdown.seconds}s</span>
                </div>
              </div>
            )}

            {isLocalPreviewOverride && IS_CLOUD_ENABLED && (
              <div className="px-6 py-2.5 bg-amber-500/15 border-b border-amber-300/25 text-[11px] text-amber-100">
                Local preview override is active, but <strong>Supabase</strong> still blocks letter contents on the server until December 25. Test with local/offline storage to view unlocked letters early.
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6">
              {isFetchingUnlocked ? (
                <div className="text-center py-12 text-amber-200/70 text-sm">
                  Unlocking Christmas envelopes from server...
                </div>
              ) : sealedEnvelopes.length === 0 ? (
                <div className="text-center py-12 text-amber-200/60 text-sm">
                  {SITE_TEXTS.galleryEmptyText}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sealedEnvelopes.map((envShell) => (
                    <SealedEnvelopeCard
                      key={envShell.id}
                      envelopeStyleId={envShell.envelopeStyle}
                      isUnlocked={isUnlocked}
                      onClick={() => handleEnvelopeClick(envShell)}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lockedNoticeOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#21150f] border border-amber-300/30 p-6 text-center shadow-2xl space-y-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#9e192f] to-[#690c1c] border-2 border-amber-300/50 mx-auto flex items-center justify-center shadow-xl">
              <Lock className="w-7 h-7 text-amber-200" />
            </div>
            <h4 className="text-lg font-bold text-amber-100">
              {SITE_TEXTS.lockedTitle}
            </h4>
            <p className="text-xs text-amber-200/80 leading-relaxed">
              {SITE_TEXTS.lockedDescription}
            </p>
            <div className="p-3 rounded-2xl bg-black/35 border border-amber-200/10 flex items-center justify-center gap-3 text-sm font-mono font-bold text-amber-300">
              <span>{countdown.days}d</span>
              <span>:</span>
              <span>{countdown.hours}h</span>
              <span>:</span>
              <span>{countdown.minutes}m</span>
              <span>:</span>
              <span>{countdown.seconds}s</span>
            </div>
            <button
              type="button"
              onClick={() => setLockedNoticeOpen(false)}
              className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#1c130e] text-xs font-bold shadow-lg transition-all"
            >
              {SITE_TEXTS.lockedDismissButton}
            </button>
          </div>
        </div>
      )}

      {openedMessage && isOwnerAuthenticated && isUnlocked && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[90vh] rounded-3xl bg-[#f7efe1] text-[#2b1a10] border-4 border-[#c99e3e] shadow-2xl overflow-hidden flex flex-col text-left">
            <div className="px-6 py-4 bg-[#751223] text-amber-100 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 text-left">
                <Star className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0" />
                <span className="text-xs font-bold uppercase tracking-widest">
                  {SITE_TEXTS.unlockedBadge}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOpenedMessage(null)}
                className="p-1 rounded-lg hover:bg-white/10 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 sm:p-7 space-y-5 overflow-y-auto text-left">
              <p className="text-base sm:text-lg leading-relaxed font-serif italic text-[#2c190e] whitespace-pre-wrap text-left">
                “{openedMessage.content}”
              </p>

              {Array.isArray(openedMessage.photos) && openedMessage.photos.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e4a32] flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-[#8f162a]" />
                    <span>The Art of Remembering</span>
                  </div>
                  <div
                    className={`grid gap-2.5 ${
                      openedMessage.photos.length === 1
                        ? 'grid-cols-1'
                        : 'grid-cols-2'
                    }`}
                  >
                    {openedMessage.photos.map((photo, idx) => (
                      <div
                        key={photo.id || idx}
                        className="rounded-2xl overflow-hidden border-2 border-[#d9c39e] bg-[#ede0c9] shadow-md"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.name || `Christmas memory ${idx + 1}`}
                          className="w-full max-h-60 object-cover block"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {openedMessage.song && (
                <div className="rounded-2xl bg-[#24160e] border border-[#c99e3e]/60 p-3.5 text-amber-50 shadow-inner space-y-2.5 text-left">
                  <div className="flex items-center gap-2.5 text-left">
                    <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center text-amber-300 shrink-0 overflow-hidden">
                      {openedMessage.song.artworkUrl ? (
                        <img
                          src={openedMessage.song.artworkUrl}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Music className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 text-left">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                        Dedicated Song Clip
                      </div>
                      <div className="text-xs font-bold text-amber-50 truncate">
                        {openedMessage.song.title}
                      </div>
                      <div className="text-[11px] text-amber-200/75 truncate">
                        {openedMessage.song.artist}
                      </div>
                    </div>
                  </div>

                  <EmbeddedStudioSongPlayer
                    song={openedMessage.song}
                    autoPlay={true}
                    compact={false}
                  />
                </div>
              )}

              <div className="pt-4 border-t border-[#d9c39e] flex items-center justify-between text-left">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#7a5840]">
                    {SITE_TEXTS.unlockedFromLabel}
                  </div>
                  <div className="text-lg font-bold text-[#751223]">
                    {openedMessage.senderName}
                  </div>
                </div>
                <div className="w-11 h-11 rounded-full bg-[#c99a2e] text-amber-50 flex items-center justify-center shadow-md shrink-0">
                  <Heart className="w-5 h-5 fill-current" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}