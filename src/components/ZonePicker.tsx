import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useZoneStore } from '@/store/zoneStore';
import { useTheme } from '@/theme/useTheme';

// Lets the user pick the active zone when the device position is off or they want to look elsewhere.
export function ZonePicker({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors, spacing, radius, typography } = useTheme();
  const { setManual, useDevice } = useZoneStore();
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    const ok = await setManual(query);
    setBusy(false);
    if (!ok) {
      setError('Lieu introuvable. Essaie « Paris 11e » ou « Marseille Vieux-Port ».');
      return;
    }
    setQuery('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable
          onPress={() => undefined}
          style={{ backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, gap: spacing.md }}
        >
          <Text style={[typography.title, { color: colors.text }]}>Changer de zone</Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>Cherche autour d’un quartier ou d’une ville, où que tu sois.</Text>
          <Input icon="search" placeholder="Ville ou quartier" value={query} onChangeText={setQuery} onSubmitEditing={submit} error={error ?? undefined} />
          <Button label="Valider la zone" onPress={submit} loading={busy} />
          <Button
            label="Utiliser ma position"
            icon="locate"
            variant="secondary"
            onPress={async () => {
              await useDevice();
              onClose();
            }}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
