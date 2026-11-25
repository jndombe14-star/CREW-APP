import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { IconCircle } from '@/components/IconCircle';
import { Input } from '@/components/Input';
import { OtpInput } from '@/components/OtpInput';
import { Screen } from '@/components/Screen';
import { PASSWORD_RULES, frenchAuthError, passwordScore } from '@/lib/authErrors';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

// Two steps in one screen: ask for the e-mail, then enter the 6-digit code + new password.
export default function ForgotPassword() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sendCode = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Renseigne ton adresse e-mail.');
      return;
    }
    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim());
    setLoading(false);
    if (resetError) {
      setError(frenchAuthError(resetError.message));
      return;
    }
    setInfo('Si un compte existe avec cette adresse, un e-mail vient d’être envoyé.');
    setStep('reset');
  };

  const resetPassword = async () => {
    setError(null);
    if (passwordScore(password) < PASSWORD_RULES.length) {
      setError('Le nouveau mot de passe doit contenir 8 caractères, 1 chiffre et 1 symbole.');
      return;
    }
    setLoading(true);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'recovery' });
    if (verifyError) {
      setLoading(false);
      setError(frenchAuthError(verifyError.message));
      return;
    }
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) {
      setError(frenchAuthError(updateError.message));
      return;
    }
    router.replace('/');
  };

  return (
    <Screen scroll>
      <BackBar title="Mot de passe oublié" />

      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.md }}>
        <IconCircle name="key-outline" tone="collab" size={72} />
        <Text style={[typography.headline, { color: colors.text, textAlign: 'center' }]}>
          {step === 'request' ? 'Mot de passe oublié ?' : 'Nouveau mot de passe'}
        </Text>
        <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
          {step === 'request'
            ? 'Pas de panique ! Indique ton adresse e-mail pour recevoir un code de réinitialisation.'
            : `Entre le code à 6 chiffres reçu à ${email.trim()} puis choisis ton nouveau mot de passe.`}
        </Text>
      </View>

      {step === 'request' ? (
        <Card style={{ gap: spacing.md }}>
          <Input
            label="Adresse e-mail"
            icon="mail-outline"
            placeholder="alex@exemple.com"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            Le code est valable pendant 1 heure. Nous ne stockons jamais ton mot de passe en clair.
          </Text>
          {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
          <Button label="Envoyer le code" iconRight="send" onPress={sendCode} loading={loading} />
          <Button label="J'ai déjà un code" variant="ghost" onPress={() => email.trim() && setStep('reset')} disabled={!email.trim()} />
        </Card>
      ) : (
        <View style={{ gap: spacing.lg }}>
          <OtpInput value={code} onChange={setCode} />
          <Input
            label="Nouveau mot de passe"
            icon="lock-closed-outline"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            hint="8 caractères minimum, avec 1 chiffre et 1 symbole."
          />
          {info ? <Text style={[typography.body, { color: colors.success }]}>{info}</Text> : null}
          {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
          <Button label="Changer mon mot de passe" iconRight="arrow-forward" onPress={resetPassword} loading={loading} disabled={code.length < 6 || !password} />
          <Button label="Renvoyer un code" variant="secondary" onPress={sendCode} />
        </View>
      )}

      <Button label="Revenir à la connexion" variant="secondary" icon="arrow-back" onPress={() => router.replace('/login')} />
    </Screen>
  );
}
