import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { IconCircle } from '@/components/IconCircle';
import { OtpInput } from '@/components/OtpInput';
import { Screen } from '@/components/Screen';
import { frenchAuthError } from '@/lib/authErrors';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

const RESEND_DELAY = 60;

// Shown when the project requires e-mail confirmation: the user types the 6-digit code
// from the message. Success signs them in (the auth listener does the rest).
export default function VerifyEmail() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(RESEND_DELAY);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const confirm = async () => {
    if (!email) return;
    setError(null);
    setLoading(true);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' });
    setLoading(false);
    if (verifyError) {
      setError(frenchAuthError(verifyError.message));
      return;
    }
    router.replace('/');
  };

  const resend = async () => {
    if (!email || secondsLeft > 0) return;
    setError(null);
    const { error: resendError } = await supabase.auth.resend({ type: 'signup', email });
    if (resendError) {
      setError(frenchAuthError(resendError.message));
      return;
    }
    setInfo('Nouveau code envoyé.');
    setSecondsLeft(RESEND_DELAY);
  };

  return (
    <Screen scroll>
      <BackBar title="Vérification" />

      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.lg }}>
        <IconCircle name="mail-open-outline" tone="pro" size={72} />
        <Text style={[typography.headline, { color: colors.text, textAlign: 'center' }]}>Vérifie ton adresse e-mail</Text>
        <Text style={[typography.body, { color: colors.textMuted, textAlign: 'center' }]}>
          Nous avons envoyé un code de confirmation à 6 chiffres à
        </Text>
        <View style={{ backgroundColor: colors.secondarySoft, borderRadius: radius.full, paddingVertical: 6, paddingHorizontal: spacing.md }}>
          <Text style={[typography.bodyStrong, { color: colors.text }]}>{email ?? '—'}</Text>
        </View>
      </View>

      <OtpInput value={code} onChange={setCode} />

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          {secondsLeft > 0 ? `Renvoyer dans 00:${String(secondsLeft).padStart(2, '0')}` : 'Tu n’as rien reçu ?'}
        </Text>
        <Text
          onPress={resend}
          style={[typography.bodyStrong, { color: secondsLeft > 0 ? colors.textSubtle : colors.primary }]}
        >
          Renvoyer un code
        </Text>
      </View>

      <Card style={{ backgroundColor: colors.surfaceAlt }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Tu ne trouves pas l'e-mail ? Pense à vérifier ton dossier courriers indésirables, ou réessaie dans quelques instants.
        </Text>
      </Card>

      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}
      {info ? <Text style={[typography.body, { color: colors.success }]}>{info}</Text> : null}

      <Button label="Confirmer mon e-mail" iconRight="arrow-forward" onPress={confirm} loading={loading} disabled={code.length < 6} />
      <Button label="Revenir à la connexion" variant="secondary" onPress={() => router.replace('/login')} />
    </Screen>
  );
}
