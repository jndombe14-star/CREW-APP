import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { DemoAccounts } from '@/components/DemoAccounts';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { frenchAuthError } from '@/lib/authErrors';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

export default function Login() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const onSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Renseigne ton e-mail et ton mot de passe.');
      return;
    }
    setLoading(true);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (signInError) {
      if (signInError.message.toLowerCase().includes('email not confirmed')) {
        router.push({ pathname: '/verify-email', params: { email: email.trim() } });
        return;
      }
      setError(frenchAuthError(signInError.message));
      return;
    }
    router.replace('/');
  };

  return (
    <Screen scroll>
      <BackBar title="Connexion" />

      <View style={{ gap: spacing.xs }}>
        <Badge label="Session créateur" tone="collab" />
        <Text style={[typography.headline, { color: colors.text, marginTop: spacing.xs }]}>Bon retour sur CREW</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Retrouve ta communauté créative et tes collaborations en cours.
        </Text>
      </View>

      {/* Apple / Google sign-in need provider credentials we don't have yet: shown, not faked. */}
      <View style={{ gap: spacing.sm }}>
        {[
          { label: 'Continuer avec Apple', icon: 'logo-apple' as const },
          { label: 'Continuer avec Google', icon: 'logo-google' as const },
        ].map((provider) => (
          <View
            key={provider.label}
            style={{
              height: 48,
              borderRadius: radius.md,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.sm,
              opacity: 0.55,
            }}
          >
            <Icon name={provider.icon} size={18} color={colors.text} />
            <Text style={[typography.labelLg, { color: colors.text }]}>{provider.label}</Text>
            <Badge label="Bientôt" tone="neutral" />
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <Text style={[typography.caption, { color: colors.textMuted }]}>ou avec ton adresse e-mail</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>

      <View style={{ gap: spacing.md }}>
        <Input
          label="Adresse e-mail"
          icon="at"
          placeholder="alex@exemple.com"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
        <View style={{ gap: spacing.xs }}>
          <Input
            label="Mot de passe"
            icon="lock-closed-outline"
            placeholder="••••••••"
            secureTextEntry={!showPassword}
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
            onSubmitEditing={onSubmit}
            right={
              <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
              </Pressable>
            }
          />
          <Pressable onPress={() => router.push('/forgot-password')} style={{ alignSelf: 'flex-end' }}>
            <Text style={[typography.label, { color: colors.primary }]}>Mot de passe oublié ?</Text>
          </Pressable>
        </View>
      </View>

      {error ? (
        <View style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md }}>
          <Text style={[typography.body, { color: colors.danger }]}>{error}</Text>
        </View>
      ) : null}

      <Button label="Se connecter" iconRight="arrow-forward" onPress={onSubmit} loading={loading} />

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.xs }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>Pas encore de compte ?</Text>
        <Pressable onPress={() => router.push('/register')}>
          <Text style={[typography.bodyStrong, { color: colors.primary }]}>Créer un compte</Text>
        </Pressable>
      </View>

      <DemoAccounts />
    </Screen>
  );
}
