import { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme/useTheme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? colors.text} />;
}
