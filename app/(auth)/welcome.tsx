import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BrandMark } from '@/components/BrandMark';
import { Button } from '@/components/Button';
import { IconCircle } from '@/components/IconCircle';
import { Screen } from '@/components/Screen';
import { useBetaStatus } from '@/features/beta/useBeta';
import { useTheme } from '@/theme/useTheme';

const POINTS = [
  { icon: 'flash-outline' as const, tone: 'collab' as const, title: 'Trouve quelqu’un de dispo', text: 'Vidéaste, modèle, photographe : vois qui est prêt à tourner près de toi, maintenant.' },
  { icon: 'megaphone-outline' as const, tone: 'pro' as const, title: 'Publie un besoin', text: 'Décris ton idée, choisis ton équipe et tourne ensemble. Gratuit pour débuter.' },
  { icon: 'briefcase-outline' as const, tone: 'info' as const, title: 'Propose tes services', text: 'Pro de l’image ? Reçois des demandes de devis de créateurs et de marques.' },
];

export default function Welcome() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const inviteRequired = useBetaStatus().data?.invite_required === true;

  return (
    <Screen scroll>
      <View style={{ gap: spacing.lg, paddingTop: spacing.lg }}>
        <BrandMark size={52} />
        <View style={{ gap: spacing.sm }}>
          <Text style={[typography.display, { color: colors.text }]}>
            Trouve tes gens.{'\n'}
            <Text style={{ color: colors.primary }}>Crée ensemble.</Text>
          </Text>
          <Text style={[typography.bodyLg, { color: colors.textMuted }]}>
            La communauté des créateurs de contenu : on tourne où on veut, quand on veut.
          </Text>
        </View>
      </View>

      <View style={{ gap: spacing.lg }}>
        {POINTS.map((point) => (
          <View key={point.title} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <IconCircle name={point.icon} tone={point.tone} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.bodyStrong, { color: colors.text }]}>{point.title}</Text>
              <Text style={[typography.body, { color: colors.textMuted }]}>{point.text}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        <Button label="Créer mon compte" iconRight="arrow-forward" onPress={() => router.push('/register')} />
        <Button label="J'ai déjà un compte" variant="secondary" onPress={() => router.push('/login')} />
        {inviteRequired ? (
          <Pressable onPress={() => router.push('/waitlist')} style={{ alignItems: 'center', paddingVertical: spacing.xs }}>
            <Text style={[typography.body, { color: colors.textMuted }]}>
              Bêta privée — <Text style={{ color: colors.primary, textDecorationLine: 'underline' }}>rejoindre la liste d'attente</Text>
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Screen>
  );
}
