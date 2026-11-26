import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MIcon } from '@/components/MIcon';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

const ACCOUNTS = [
  { email: 'marc@crew.test', name: 'Marc Visuel', role: 'Créateur · projets & portfolio' },
  { email: 'sana@crew.test', name: 'Sana Model', role: 'Créatrice vérifiée' },
  { email: 'lea@crew.test', name: 'Léa Films', role: 'Créatrice · cadreuse' },
  { email: 'theo@crew.test', name: 'Théo Sound', role: 'Créateur · son' },
  { email: 'nina@crew.test', name: 'Nina Photo', role: 'PRO · photographe' },
  { email: 'karim@crew.test', name: 'Karim Cut', role: 'PRO · monteur · administrateur' },
];

// Quick login for the seeded demo accounts. It only renders when EXPO_PUBLIC_DEMO_PASSWORD is set,
// which only happens in `.env.local` of the local dev backend (use-lan.sh): never on the real project.
export function DemoAccounts() {
  const { colors, st } = useTheme();
  const password = process.env.EXPO_PUBLIC_DEMO_PASSWORD;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!password) return null;

  const signIn = async (email: string) => {
    setBusy(email);
    setError(null);
    const { error: e } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(null);
    if (e) setError(`Connexion impossible (${e.message}). La base locale est-elle démarrée ? ./local-dev/start.sh`);
  };

  return (
    <View style={{ backgroundColor: colors.tertiaryFixed, borderRadius: st.radius.xl, padding: st.space.md, gap: st.space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs }}>
        <MIcon name="science" size={18} color={colors.tertiary} />
        <Text style={[st.type.labelLg, { color: colors.onTertiaryFixed }]}>Comptes de démo (base locale)</Text>
      </View>
      {ACCOUNTS.map((a) => (
        <Pressable key={a.email} onPress={() => signIn(a.email)} disabled={!!busy} style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.lg, padding: st.space.xs + 2, opacity: busy && busy !== a.email ? 0.5 : 1 }}>
          <View style={{ flex: 1 }}>
            <Text style={[st.type.labelLg, { color: colors.onSurface }]}>{a.name}</Text>
            <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>
              {a.email} · {a.role}
            </Text>
          </View>
          <Text style={[st.type.labelMd, { color: colors.primary, fontFamily: 'PlusJakartaSans_700Bold' }]}>{busy === a.email ? '…' : 'Se connecter'}</Text>
        </Pressable>
      ))}
      {error ? <Text style={[st.type.bodySm, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}
