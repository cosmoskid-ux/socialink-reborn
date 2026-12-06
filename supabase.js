import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://cpsgwqwiwjcqimsipmxy.supabase.co';
const SUPABASE_KEY = 'sb_publishable_2g1qRPG_KouI9szLece8KQ_FX_gWdhn';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

window.supabaseClient = supabase;

console.log('Socialink Supabase connection initialized.');

async function startSocialinkSession() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();

  if (sessionError) {
    console.error('Session error:', sessionError.message);
    return null;
  }

  if (sessionData.session) {
    console.log('Socialink session restored.');
    return sessionData.session;
  }

  const { data, error } = await supabase.auth.signInAnonymously();

  if (error) {
    console.error('Sign-in error:', error.message);
    return null;
  }

  console.log('Socialink anonymous session ready.');
  return data.session;
}


window.socialinkSessionReady = startSocialinkSession();

async function socialinkCurrentUser() {
  const session = await window.socialinkSessionReady;
  if (!session?.user?.id) throw new Error('Your Socialink session is not ready.');
  return session.user;
}

async function socialinkSyncProfile(profile) {
  const user = await socialinkCurrentUser();
  const handle = String(profile?.handle || '').trim().replace(/^@/, '');
  const displayName = String(profile?.name || '').trim();
  if (!handle || !displayName) return null;
  let avatarUrl = profile.photo || null;
  if (typeof avatarUrl === 'string' && avatarUrl.startsWith('data:')) {
    const blob = await (await fetch(avatarUrl)).blob();
    const mime = blob.type || 'image/jpeg';
    const extension = mime.includes('svg') ? 'svg' : mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
    const path = user.id + '/avatar.' + extension;
    const { error: uploadError } = await supabase.storage.from('socialink-avatars')
      .upload(path, blob, { upsert: true, contentType: mime, cacheControl: '3600' });
    if (uploadError) throw uploadError;
    avatarUrl = supabase.storage.from('socialink-avatars').getPublicUrl(path).data.publicUrl;
  }
  const row = {
    id: user.id,
    handle,
    display_name: displayName,
    avatar_url: avatarUrl,
    bio: String(profile.bio || ''),
    updated_at: new Date().toISOString()
  };
  const { data, error } = await supabase.from('socialink_profiles')
    .upsert(row, { onConflict: 'id' })
    .select('id,handle,display_name,avatar_url,bio')
    .single();
  if (error) throw error;
  return data;
}

async function socialinkFindProfile(displayName) {
  const name = String(displayName || '').trim();
  if (!name) return null;
  const { data, error } = await supabase.from('socialink_profiles')
    .select('id,handle,display_name,avatar_url')
    .ilike('display_name', name)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function socialinkPublishSpotlight(item) {
  const user = await socialinkCurrentUser();
  if (!item?.data || !/^data:/.test(item.data)) {
    throw new Error('This Spotlight has no uploadable media.');
  }
  const blob = await (await fetch(item.data)).blob();
  const isVideo = String(item.type || '').toLowerCase() === 'video' || blob.type.startsWith('video/');
  const extension = isVideo ? 'mp4' : (blob.type.includes('png') ? 'png' : 'jpg');
  const path = user.id + '/' + String(item.id) + '.' + extension;
  const { error: uploadError } = await supabase.storage.from('socialink-spotlights')
    .upload(path, blob, { upsert: true, contentType: blob.type || (isVideo ? 'video/mp4' : 'image/jpeg'), cacheControl: '3600' });
  if (uploadError) throw uploadError;
  const { data: publicData } = supabase.storage.from('socialink-spotlights').getPublicUrl(path);
  const publicUrl = publicData.publicUrl;
  const row = {
    id: String(item.id),
    owner_id: user.id,
    media_path: path,
    thumbnail_path: isVideo ? null : path,
    media_type: isVideo ? 'video' : 'image',
    caption: String(item.caption || item.text || ''),
    created_at: new Date(Number(item.createdAt) || Date.now()).toISOString(),
    expires_at: new Date((Number(item.createdAt) || Date.now()) + 86400000).toISOString()
  };
  const { error: rowError } = await supabase.from('socialink_spotlights').upsert(row, { onConflict: 'id' });
  if (rowError) throw rowError;
  return { path, publicUrl };
}

async function socialinkSendPrivateMessage(recipientId, message) {
  const user = await socialinkCurrentUser();
  if (!recipientId || recipientId === user.id) throw new Error('This conversation does not have a valid recipient account yet.');
  const row = {
    sender_id: user.id,
    recipient_id: recipientId,
    message_text: String(message.text || ''),
    reaction_emoji: message.emoji || null,
    spotlight_id: message.spotlightId || null,
    spotlight_preview_path: message.spotlightPreviewPath || null
  };
  const { data, error } = await supabase.from('socialink_private_messages')
    .insert(row).select('id,sender_id,recipient_id,message_text,reaction_emoji,spotlight_id,spotlight_preview_path,created_at').single();
  if (error) throw error;
  return data;
}

async function socialinkLoadPrivateThread(recipientId) {
  const user = await socialinkCurrentUser();
  const [sent, received] = await Promise.all([
    supabase.from('socialink_private_messages').select('id,sender_id,recipient_id,message_text,reaction_emoji,spotlight_id,spotlight_preview_path,created_at').eq('sender_id', user.id).eq('recipient_id', recipientId),
    supabase.from('socialink_private_messages').select('id,sender_id,recipient_id,message_text,reaction_emoji,spotlight_id,spotlight_preview_path,created_at').eq('sender_id', recipientId).eq('recipient_id', user.id)
  ]);
  if (sent.error) throw sent.error;
  if (received.error) throw received.error;
  return [...(sent.data || []), ...(received.data || [])].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));
}

async function socialinkLoadPublishedSpotlights() {
  const { data, error } = await supabase.from('socialink_spotlights')
    .select('id,owner_id,media_path,media_type,caption,created_at,expires_at')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });
  if (error) throw error;
  const rows = data || [];
  const ids = [...new Set(rows.map(row => row.owner_id))];
  if (!ids.length) return [];
  const { data: profiles, error: profileError } = await supabase.from('socialink_profiles')
    .select('id,display_name,handle,avatar_url')
    .in('id', ids);
  if (profileError) throw profileError;
  const byId = new Map((profiles || []).map(profile => [profile.id, profile]));
  return rows.map(row => {
    const profile = byId.get(row.owner_id);
    if (!profile) return null;
    const { data: media } = supabase.storage.from('socialink-spotlights').getPublicUrl(row.media_path);
    return {
      id: row.id,
      type: row.media_type,
      data: media.publicUrl,
      caption: row.caption || '',
      text: row.caption || '',
      ownerName: profile.display_name,
      ownerHandle: profile.handle,
      ownerAvatar: profile.avatar_url || '✦',
      createdAt: new Date(row.created_at).getTime(),
      engagement: { likes: true, comments: true, reactions: true }
    };
  }).filter(Boolean);
}

window.socialinkCloud = {
  syncProfile: socialinkSyncProfile,
  findProfile: socialinkFindProfile,
  publishSpotlight: socialinkPublishSpotlight,
  sendPrivateMessage: socialinkSendPrivateMessage,
  loadPrivateThread: socialinkLoadPrivateThread,
  loadPublishedSpotlights: socialinkLoadPublishedSpotlights
};

// The page's classic scripts can run before this module finishes loading.
// Sync the saved local profile once the anonymous/authenticated session is ready.
window.socialinkSessionReady.then(() => {
  try {
    const profile = JSON.parse(localStorage.getItem('socialink-profile-v1') || '{}');
    if (profile.handle && profile.name) {
      return window.socialinkCloud.syncProfile(profile).then(row => {
        if (row?.avatar_url && row.avatar_url !== profile.photo) {
          localStorage.setItem('socialink-profile-v1', JSON.stringify({ ...profile, photo: row.avatar_url }));
        }
        return row;
      });
    }
  } catch (error) {
    console.warn('Socialink profile bootstrap sync:', error.message);
  }
}).catch(error => console.warn('Socialink session bootstrap:', error.message));


