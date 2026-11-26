import { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { useTheme } from '@/theme/useTheme';

// Material icons addressed with the exact names used in the Stitch export (snake_case,
// e.g. "folder_special"), so screens can be ported from the HTML without renaming.
export type MIconName = string;

export function MIcon({ name, size = 24, color }: { name: MIconName; size?: number; color?: string }) {
  const { colors } = useTheme();
  // A few Symbols-only glyphs of the export have a close Material equivalent.
  const alias: Record<string, string> = { target: 'track_changes', explore_nearby: 'near_me' };
  const glyph = (alias[name] ?? name).replace(/_/g, '-') as ComponentProps<typeof MaterialIcons>['name'];
  return <MaterialIcons name={glyph} size={size} color={color ?? colors.onSurface} />;
}
