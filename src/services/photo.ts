import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

export type PickedPhoto = { uri: string; base64: string };

/**
 * Camera or library → resized to 1024 px on the long side, JPEG 0.7 (V1 used 1024 / 0.6).
 * Enough detail for AI to read a meal or a machine display, small enough to send and keep.
 */
export async function pickPhoto(source: 'camera' | 'library'): Promise<PickedPhoto | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Camera access is off. Turn it on in Settings › myWay to take photos.');
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const landscape = (asset.width ?? 0) >= (asset.height ?? 0);
  const ctx = ImageManipulator.manipulate(asset.uri);
  ctx.resize(landscape ? { width: 1024 } : { height: 1024 });
  const image = await ctx.renderAsync();
  const out = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG, base64: true });
  if (!out.base64) return null;
  return { uri: out.uri, base64: out.base64 };
}
