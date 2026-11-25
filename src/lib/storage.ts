import * as ImagePicker from 'expo-image-picker';
import { supabase } from '@/lib/supabase';
import type { MediaType } from '@/lib/database.types';

async function pickMedia(mediaTypes: ('images' | 'videos')[]): Promise<ImagePicker.ImagePickerAsset | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Accès aux photos refusé. Active-le dans les réglages pour continuer.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes,
    quality: 0.8,
    allowsEditing: mediaTypes.length === 1 && mediaTypes[0] === 'images',
    videoMaxDuration: 60,
  });

  if (result.canceled || result.assets.length === 0) return null;
  return result.assets[0];
}

async function uploadAssetToPath(bucket: 'avatars' | 'portfolio' | 'private-docs', ownerId: string, asset: ImagePicker.ImagePickerAsset, folder?: string) {
  const extension = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${ownerId}/${folder ? `${folder}/` : ''}${Date.now()}.${extension}`;

  const response = await fetch(asset.uri);
  const arrayBuffer = await response.arrayBuffer();

  const { error } = await supabase.storage.from(bucket).upload(path, arrayBuffer, {
    contentType: asset.mimeType ?? (asset.type === 'video' ? `video/${extension}` : `image/${extension}`),
    upsert: false,
  });
  if (error) throw error;
  return path;
}

async function uploadAsset(bucket: 'avatars' | 'portfolio', ownerId: string, asset: ImagePicker.ImagePickerAsset) {
  const path = await uploadAssetToPath(bucket, ownerId, asset);
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

// Private files (report evidence, SIRET proof): stored in a non-public bucket, only the
// storage path is kept; owner and admins read them through signed URLs.
export async function pickAndUploadPrivateImage(ownerId: string, folder: string): Promise<{ path: string; name: string } | null> {
  const asset = await pickMedia(['images']);
  if (!asset) return null;
  const path = await uploadAssetToPath('private-docs', ownerId, asset, folder);
  return { path, name: asset.fileName ?? path.split('/').pop() ?? 'fichier' };
}

export async function signedUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from('private-docs').createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function pickAndUploadImage(bucket: 'avatars' | 'portfolio', ownerId: string): Promise<string | null> {
  const asset = await pickMedia(['images']);
  if (!asset) return null;
  return uploadAsset(bucket, ownerId, asset);
}

export async function pickAndUploadPortfolioMedia(
  ownerId: string
): Promise<{ url: string; mediaType: MediaType } | null> {
  const asset = await pickMedia(['images', 'videos']);
  if (!asset) return null;
  const url = await uploadAsset('portfolio', ownerId, asset);
  return { url, mediaType: asset.type === 'video' ? 'video' : 'photo' };
}
