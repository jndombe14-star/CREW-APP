import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { joinWaitlist } from '@/features/beta/useBeta';
import { useTheme } from '@/theme/useTheme';

export default function Waitlist() {
  const { colors, spacing, typography } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    const err = await joinWaitlist(email, city, note);
    setLoading(false);
    if (err) setError(err);
    else setDone(true);
  };

  return (
    <Screen scroll>
      <BackBar title="Liste d'attente" />
      <Card style={{ gap: spacing.sm, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Badge label="Bêta privée" tone="pro" />
        <Text style={[typography.headline, { color: colors.text }]}>On ouvre CREW petit à petit</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Laisse ton e-mail : on t'envoie un code d'invitation dès qu'une place se libère près de chez toi.
        </Text>
      </Card>

      {done ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.headline, { color: colors.text }]}>C'est noté ✓</Text>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Tu es sur la liste. Ton code d'invitation arrivera à l'adresse {email.trim()}.
          </Text>
          <Button label="Retour" variant="secondary" onPress={() => router.back()} />
        </Card>
      ) : (
        <View style={{ gap: spacing.md }}>
          <Input label="Adresse e-mail" icon="mail-outline" placeholder="alex@exemple.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
          <Input label="Ta ville (optionnel)" icon="location-outline" placeholder="Marseille" value={city} onChangeText={setCity} />
          <Input label="Ce que tu veux créer (optionnel)" placeholder="Vidéaste, modèle, marque…" value={note} onChangeText={setNote} maxLength={300} />
          {error ? (
            <View style={{ backgroundColor: colors.dangerSoft, borderRadius: 12, padding: spacing.md }}>
              <Text style={[typography.body, { color: colors.danger }]}>{error}</Text>
            </View>
          ) : null}
          <Button label="Rejoindre la liste" iconRight="arrow-forward" onPress={submit} loading={loading} disabled={!email.includes('@')} />
        </View>
      )}
    </Screen>
  );
}
