import { useState } from 'react';
import { Modal, Pressable, Share, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Icon, IconName } from '@/components/Icon';
import { useBlockUser, useIsBlocked, useUnblockUser } from '@/features/trust-safety/useBlocking';
import { useTheme } from '@/theme/useTheme';
import { safeBack } from '@/lib/nav';

// "⋮" menu on someone else's profile: share, report, block / unblock.
export function ProfileMenu({ profileId, name }: { profileId: string; name: string }) {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { data: isBlocked } = useIsBlocked(profileId);
  const block = useBlockUser();
  const unblock = useUnblockUser();

  const items: { icon: IconName; label: string; danger?: boolean; onPress: () => void }[] = [
    { icon: 'share-social-outline', label: 'Partager ce profil', onPress: () => Share.share({ message: `Découvre ${name} sur CREW !` }) },
    { icon: 'flag-outline', label: 'Signaler', onPress: () => router.push({ pathname: '/report/[id]', params: { id: profileId } }) },
    {
      icon: isBlocked ? 'checkmark-circle-outline' : 'ban-outline',
      label: isBlocked ? 'Débloquer' : 'Bloquer',
      danger: !isBlocked,
      onPress: async () => {
        if (isBlocked) await unblock.mutateAsync(profileId);
        else {
          await block.mutateAsync(profileId);
          safeBack(router);
        }
      },
    },
  ];

  return (
    <>
      <Pressable onPress={() => setOpen(true)} hitSlop={8} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="ellipsis-vertical" size={22} color={colors.text} />
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: spacing.xs }}>
            {items.map((item) => (
              <Pressable
                key={item.label}
                onPress={async () => {
                  setOpen(false);
                  await item.onPress();
                }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}
              >
                <Icon name={item.icon} size={22} color={item.danger ? colors.danger : colors.text} />
                <Text style={[typography.bodyLg, { color: item.danger ? colors.danger : colors.text }]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
