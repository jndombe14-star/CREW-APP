import { Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/useTheme';

export function OfflineBanner() {
  const { colors, spacing, typography } = useTheme();
  const net = NetInfo.useNetInfo();
  if (net.isConnected !== false) return null;

  return (
    <View style={{ backgroundColor: colors.warning, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <Icon name="cloud-offline-outline" size={18} color="#FFF" />
      <Text style={[typography.caption, { color: '#FFF', flex: 1 }]}>
        Hors-ligne : les données affichées peuvent être anciennes et les envois sont impossibles pour l'instant. Tes brouillons déjà enregistrés sont conservés.
      </Text>
    </View>
  );
}
