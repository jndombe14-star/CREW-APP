import { View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

type Props = {
  isAvailable: boolean;
  hasUpcomingBooking?: boolean;
  size?: number;
};

// Green = "disponible maintenant" is on, orange = off. A yellow ring around the dot means
// this person already has an upcoming confirmed booking/collaboration.
export function AvailabilityDot({ isAvailable, hasUpcomingBooking = false, size = 12 }: Props) {
  const { colors } = useTheme();
  const ringSize = size + 6;

  return (
    <View
      style={{
        width: ringSize,
        height: ringSize,
        borderRadius: ringSize / 2,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: hasUpcomingBooking ? 2 : 0,
        borderColor: colors.ring,
      }}
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: isAvailable ? colors.available : colors.unavailable,
          borderWidth: 1.5,
          borderColor: '#FFFFFF',
        }}
      />
    </View>
  );
}
