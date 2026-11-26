import { Linking, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { MIcon } from '@/components/MIcon';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

// Shown instead of the app when an admin suspended the account (migration 0035). The server also
// hides the profile from others and blocks every write, so this screen is about clarity, not security.
export function SuspendedScreen({ reason }: { reason: string | null }) {
  const { colors, st } = useTheme();
  const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: st.space.lg, gap: st.space.md }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.errorContainer, alignItems: 'center', justifyContent: 'center' }}>
        <MIcon name="block" size={36} color={colors.danger} />
      </View>
      <Text style={[st.type.headlineMd, { color: colors.onSurface, textAlign: 'center' }]}>Compte suspendu</Text>
      <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, textAlign: 'center', maxWidth: 420 }]}>
        Ton compte a été suspendu par l’équipe de modération de CREW. Ton profil n’est plus visible et tu ne peux plus publier.
      </Text>
      {reason ? (
        <View style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.md, maxWidth: 420, width: '100%' }}>
          <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textTransform: 'uppercase' }]}>Motif</Text>
          <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>{reason}</Text>
        </View>
      ) : null}
      <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant, textAlign: 'center' }]}>
        Tu penses que c’est une erreur ? Écris-nous en indiquant ton @pseudo.
      </Text>
      <View style={{ width: '100%', maxWidth: 320, gap: st.space.xs }}>
        {support ? <Button label="Contacter le support" variant="secondary" icon="mail-outline" onPress={() => Linking.openURL(`mailto:${support}?subject=Compte%20suspendu`)} /> : null}
        <Button label="Se déconnecter" variant="ghost" onPress={() => supabase.auth.signOut()} />
      </View>
    </View>
  );
}
