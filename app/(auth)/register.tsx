import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Checkbox } from '@/components/Checkbox';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { PASSWORD_RULES, frenchAuthError, passwordScore } from '@/lib/authErrors';
import { checkInviteCode, useBetaStatus } from '@/features/beta/useBeta';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/useTheme';

const USERNAME_RE = /^[a-z0-9._]{3,20}$/;

function normalizeUsername(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, '_');
}

export default function Register() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [alertsOptIn, setAlertsOptIn] = useState(true);
  const [usernameState, setUsernameState] = useState<'idle' | 'checking' | 'free' | 'taken' | 'invalid'>('idle');
  const [inviteCode, setInviteCode] = useState('');
  const beta = useBetaStatus();
  const inviteRequired = beta.data?.invite_required === true;
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const normalized = normalizeUsername(username);
  const score = passwordScore(password);

  // Live uniqueness check, debounced.
  useEffect(() => {
    if (!normalized) {
      setUsernameState('idle');
      return;
    }
    if (!USERNAME_RE.test(normalized)) {
      setUsernameState('invalid');
      return;
    }
    setUsernameState('checking');
    const timer = setTimeout(async () => {
      const { count } = await supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('username', normalized);
      setUsernameState(count && count > 0 ? 'taken' : 'free');
    }, 400);
    return () => clearTimeout(timer);
  }, [normalized]);

  const usernameHint =
    usernameState === 'invalid'
      ? '3 à 20 caractères : lettres, chiffres, point ou tiret bas.'
      : usernameState === 'taken'
        ? 'Ce pseudo est déjà pris.'
        : usernameState === 'free'
          ? 'Pseudo disponible ✓'
          : 'Tu pourras le modifier plus tard à tout moment.';

  const onSubmit = async () => {
    setError(null);
    if (inviteRequired && !inviteCode.trim()) {
      setError("Saisis ton code d'invitation.");
      return;
    }
    if (usernameState !== 'free') {
      setError(usernameState === 'taken' ? 'Ce pseudo est déjà pris.' : 'Choisis un pseudo valide.');
      return;
    }
    if (!email.trim()) {
      setError('Renseigne ton adresse e-mail.');
      return;
    }
    if (score < PASSWORD_RULES.length) {
      setError('Le mot de passe doit respecter les trois règles.');
      return;
    }
    if (password !== confirm) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    if (!acceptTerms) {
      setError("Accepte les conditions d'utilisation pour continuer.");
      return;
    }

    setLoading(true);
    if (inviteRequired && !(await checkInviteCode(inviteCode))) {
      setLoading(false);
      setError("Ce code d'invitation est invalide, expiré ou déjà utilisé.");
      return;
    }
    // Profile row is created by the handle_new_user trigger from this metadata.
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: normalized, username: normalized, alerts_opt_in: alertsOptIn, ...(inviteRequired ? { invite_code: inviteCode.trim() } : {}) } },
    });
    setLoading(false);

    if (signUpError) {
      setError(frenchAuthError(signUpError.message));
      return;
    }
    if (!data.session) {
      router.replace({ pathname: '/verify-email', params: { email: email.trim() } });
    }
    // With a session, the auth gate sends a new account straight to onboarding.
  };

  const barColor = score === 3 ? colors.success : score === 2 ? colors.warning : colors.danger;

  return (
    <Screen scroll>
      <BackBar title="Créer un compte" />

      <Card style={{ gap: spacing.sm, backgroundColor: colors.secondarySoft, borderColor: colors.secondarySoft }}>
        <Badge label="100% gratuit pour débuter • 0 abonné requis" tone="pro" />
        <Text style={[typography.headline, { color: colors.text }]}>Rejoins CREW</Text>
        <Text style={[typography.body, { color: colors.textMuted }]}>
          Crée du contenu avec des vidéastes, modèles et créateurs près de chez toi.
        </Text>
      </Card>

      {inviteRequired ? (
        <View style={{ gap: spacing.xs }}>
          <Input
            label="Code d'invitation"
            icon="key-outline"
            placeholder="XXXX-XXXX"
            autoCapitalize="characters"
            autoCorrect={false}
            value={inviteCode}
            onChangeText={setInviteCode}
            hint="CREW est en bêta privée : il te faut un code pour créer un compte."
          />
          <Pressable onPress={() => router.push('/waitlist')}>
            <Text style={[typography.body, { color: colors.primary, textDecorationLine: 'underline' }]}>Pas de code ? Rejoindre la liste d'attente</Text>
          </Pressable>
        </View>
      ) : null}

      <Input
        label="Pseudo créateur"
        icon="at"
        placeholder="alex_creates"
        autoCapitalize="none"
        autoCorrect={false}
        value={username}
        onChangeText={setUsername}
        error={usernameState === 'taken' || usernameState === 'invalid' ? usernameHint : undefined}
        hint={usernameState !== 'taken' && usernameState !== 'invalid' ? usernameHint : undefined}
      />
      <Input
        label="Adresse e-mail"
        icon="mail-outline"
        placeholder="alex@exemple.com"
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
      />

      <View style={{ gap: spacing.sm }}>
        <Input
          label="Mot de passe sécurisé"
          icon="lock-closed-outline"
          secureTextEntry={!showPassword}
          autoComplete="new-password"
          value={password}
          onChangeText={setPassword}
          right={
            <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
              <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={colors.textMuted} />
            </Pressable>
          }
        />
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < score ? barColor : colors.border }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(password);
            return (
              <View
                key={rule.key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingVertical: 4,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radius.full,
                  backgroundColor: ok ? colors.successSoft : colors.surfaceStrong,
                }}
              >
                <Icon name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={12} color={ok ? colors.success : colors.textMuted} />
                <Text style={[typography.caption, { color: ok ? colors.success : colors.textMuted }]}>{rule.label}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <Input
        label="Confirmation du mot de passe"
        icon="shield-checkmark-outline"
        secureTextEntry={!showPassword}
        value={confirm}
        onChangeText={setConfirm}
        error={confirm && confirm !== password ? 'Les mots de passe ne correspondent pas.' : undefined}
      />

      <View style={{ gap: spacing.md }}>
        <Checkbox checked={acceptTerms} onChange={setAcceptTerms}>
          <Text style={[typography.body, { color: colors.text }]}>
            J'accepte les{' '}
            <Text style={{ color: colors.primary, textDecorationLine: 'underline' }} onPress={() => router.push({ pathname: '/legal', params: { doc: 'terms' } })}>
              Conditions d'Utilisation
            </Text>{' '}
            et la{' '}
            <Text style={{ color: colors.secondary, textDecorationLine: 'underline' }} onPress={() => router.push({ pathname: '/legal', params: { doc: 'charter' } })}>
              Charte de bienveillance CREW
            </Text>
            .
          </Text>
        </Checkbox>
        <Checkbox checked={alertsOptIn} onChange={setAlertsOptIn}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            Recevoir les alertes de tournages et besoins créatifs autour de moi (recommandé).
          </Text>
        </Checkbox>
      </View>

      {error ? (
        <View style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: spacing.md }}>
          <Text style={[typography.body, { color: colors.danger }]}>{error}</Text>
        </View>
      ) : null}

      <Button label="Créer mon compte" iconRight="arrow-forward" onPress={onSubmit} loading={loading} />

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing.xs }}>
        <Text style={[typography.body, { color: colors.textMuted }]}>Déjà inscrit ?</Text>
        <Pressable onPress={() => router.replace('/login')}>
          <Text style={[typography.bodyStrong, { color: colors.primary }]}>Se connecter</Text>
        </Pressable>
      </View>
    </Screen>
  );
}
