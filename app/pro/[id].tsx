import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { BackBar } from '@/components/BackBar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { DateField } from '@/components/DateField';
import { FavoriteButton } from '@/components/FavoriteButton';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { LocationField, type LocationValue } from '@/components/LocationField';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { ProfileMenu } from '@/components/ProfileMenu';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { LevelCard, ProfileHeader, SocialAccountsBlock, StatsRow } from '@/components/profile/ProfileParts';
import { useAvailabilityBlocks, useWeeklyAvailability } from '@/features/availability/useAvailability';
import { useCreateBooking } from '@/features/bookings/useCreateBooking';
import { useProfileBadges, useProfileStats, usePublicPortfolio, useSocialAccounts } from '@/features/profile-detail/useProfileExtras';
import { useProProfileDetail } from '@/features/profile-detail/useProProfileDetail';
import { useProfileRating, useReviewsForProfile } from '@/features/reviews/useReviews';
import { isAvailableNow } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

const DAY_LABELS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const UNIT_LABEL: Record<string, string> = { hour: '/ heure', day: '/ jour', project: '/ projet', photo: '/ photo', video: '/ vidéo', from: 'à partir de', negotiable: 'à négocier' };

const toDateString = (d: Date) => d.toISOString().slice(0, 10);
const toTimeString = (d: Date) => d.toTimeString().slice(0, 5);

export default function ProProfileDetail() {
  const { colors, spacing, radius, typography } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { data: pro, isLoading } = useProProfileDetail(id);
  const { data: rating } = useProfileRating(id);
  const { data: reviews } = useReviewsForProfile(id);
  const { data: portfolio } = usePublicPortfolio(id);
  const { data: accounts } = useSocialAccounts(id);
  const { data: badges } = useProfileBadges(id);
  const { data: stats } = useProfileStats(id);
  const { data: weekly } = useWeeklyAvailability(pro?.id);
  const { data: blocks } = useAvailabilityBlocks(pro?.id);
  const createBooking = useCreateBooking();

  const [bookingFor, setBookingFor] = useState<string | null>(null);
  const [date, setDate] = useState<Date | null>(null);
  const [time, setTime] = useState<Date | null>(null);
  const [place, setPlace] = useState<LocationValue>({ address: '', latitude: null, longitude: null });
  const [note, setNote] = useState('');
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contact = useMutation({
    mutationFn: async () => {
      const { data, error: e } = await supabase.rpc('start_conversation', { other_profile_id: id });
      if (e) throw e;
      return data as string;
    },
    onSuccess: (conv) => router.push(`/chat/${conv}`),
  });

  if (isLoading) return <Screen><ActivityIndicator color={colors.primary} /></Screen>;
  if (!pro || !pro.profiles) return <Screen><BackBar title="Profil PRO" /><Text style={[typography.body, { color: colors.textMuted }]}>Profil introuvable.</Text></Screen>;

  const profile = pro.profiles;
  const mine = myId === profile.id;
  const available = isAvailableNow(pro.is_available, pro.available_until);
  const verified = profile.verification_level === 'pro';

  const submitBooking = async () => {
    setError(null);
    if (!bookingFor) return;
    if (!date) return setError('Choisis une date.');
    try {
      await createBooking.mutateAsync({
        serviceId: bookingFor,
        professionalProfileId: pro.id,
        requestedDate: toDateString(date),
        requestedTime: time ? toTimeString(time) : null,
        location: place.address.trim() || null,
        latitude: place.latitude,
        longitude: place.longitude,
        message: note.trim() || null,
      });
      setSuccess(true);
      setBookingFor(null);
      setDate(null);
      setTime(null);
      setNote('');
      setPlace({ address: '', latitude: null, longitude: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Impossible d'envoyer la demande.");
    }
  };

  return (
    <Screen scroll>
      <BackBar title="Profil PRO" overline="CREW" right={!mine ? <ProfileMenu profileId={profile.id} name={profile.full_name} /> : undefined} />

      <ProfileHeader
        profile={profile}
        available={available}
        tagline={available ? 'Disponibilité immédiate' : null}
        chips={[{ label: verified ? 'PRO certifié' : 'PRO', tone: verified ? 'info' : 'pro' }]}
      />

      <Card style={{ gap: spacing.xs }}>
        <Text style={[typography.subtitle, { color: colors.text }]}>{pro.headline}</Text>
        {profile.bio ? <Text style={[typography.body, { color: colors.textMuted }]}>{profile.bio}</Text> : null}
        {pro.service_area ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="location-outline" size={14} color={colors.primary} />
            <Text style={[typography.caption, { color: colors.textMuted }]}>{pro.service_area}{pro.travels ? ' · déplacements possibles' : ''}</Text>
          </View>
        ) : null}
      </Card>

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <Icon name={verified ? 'shield-checkmark' : 'shield-outline'} size={24} color={verified ? colors.success : colors.textSubtle} />
          <View style={{ flex: 1 }}>
            <Text style={[typography.bodyStrong, { color: colors.text }]}>{verified ? 'PRO vérifié' : 'Profil PRO non vérifié'}</Text>
            <Text style={[typography.caption, { color: colors.textMuted }]}>
              {verified ? `SIRET contrôlé${pro.company_name ? ` · ${pro.company_name}` : ''}` : "Aucune vérification d'entreprise pour le moment."}
            </Text>
          </View>
        </View>
        {pro.insurance_declared ? (
          <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Icon name="umbrella-outline" size={22} color={colors.secondary} />
            <Text style={[typography.body, { color: colors.text, flex: 1 }]}>Assurance responsabilité civile professionnelle déclarée par le prestataire.</Text>
          </View>
        ) : null}
      </Card>

      <LevelCard xp={profile.xp} badges={badges} />

      <StatsRow
        items={[
          { value: rating ? `${Number(rating.avg_rating).toFixed(1)} ★` : '—', label: rating ? `${rating.review_count} avis vérifiés` : "Pas encore d'avis" },
          { value: String(pro.services?.length ?? 0), label: 'Services' },
          { value: String(stats?.collabs_completed ?? 0), label: 'Collabs livrées' },
        ]}
      />

      {!mine ? (
        <View style={{ gap: spacing.sm }}>
          <Button label="Demander un devis" icon="document-text" onPress={() => router.push({ pathname: '/quotes/new', params: { proId: pro.id } })} />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <Button label={`Contacter ${profile.full_name.split(' ')[0]}`} icon="chatbubble-outline" variant="secondary" onPress={() => contact.mutate()} loading={contact.isPending} />
            </View>
            <FavoriteButton profileId={profile.id} boxed />
          </View>
        </View>
      ) : (
        <Button label="Gérer mon profil PRO" icon="create-outline" onPress={() => router.push('/profile-edit/pro')} />
      )}

      {(pro.services?.length ?? 0) > 0 ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Catalogue de services" subtitle="Tarifs indicatifs, devis personnalisé sur demande" />
          {pro.services.map((s) => (
            <Card key={s.id} style={{ gap: spacing.sm }}>
              {s.tags.length > 0 ? (
                <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
                  {s.tags.map((t) => <Badge key={t} label={t} tone="pro" />)}
                </View>
              ) : null}
              <Text style={[typography.subtitle, { color: colors.text }]}>{s.title}</Text>
              {s.description ? <Text style={[typography.body, { color: colors.textMuted }]}>{s.description}</Text> : null}
              {s.inclusions.map((inc) => (
                <View key={inc} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                  <Icon name="checkmark-circle" size={16} color={colors.success} />
                  <Text style={[typography.body, { color: colors.text, flex: 1 }]}>{inc}</Text>
                </View>
              ))}
              {s.delivery_note ? <Text style={[typography.caption, { color: colors.textMuted }]}>Livraison : {s.delivery_note}</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text style={[typography.micro, { color: colors.textMuted }]}>TARIF INDICATIF</Text>
                  <Text style={[typography.title, { color: colors.text }]}>
                    {s.price_amount ? `${s.price_amount} €` : 'Sur devis'} <Text style={[typography.caption, { color: colors.textMuted }]}>{UNIT_LABEL[s.price_unit]}</Text>
                  </Text>
                </View>
              </View>
              {!mine ? (
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Button label="Devis" size="sm" icon="document-text-outline" onPress={() => router.push({ pathname: '/quotes/new', params: { proId: pro.id, serviceId: s.id } })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Button label={bookingFor === s.id ? 'Annuler' : 'Réserver'} size="sm" variant="secondary" icon="calendar-outline" onPress={() => setBookingFor(bookingFor === s.id ? null : s.id)} />
                  </View>
                </View>
              ) : null}

              {bookingFor === s.id ? (
                <View style={{ gap: spacing.sm }}>
                  <DateField label="Date" mode="date" value={date} onChange={setDate} minimumDate={new Date()} />
                  <DateField label="Heure (optionnel)" mode="time" value={time} onChange={setTime} />
                  {(() => {
                    if (!date) return null;
                    const blocked = blocks?.some((b) => b.blocked_date === toDateString(date));
                    const hasWeekly = (weekly?.length ?? 0) > 0;
                    const workDay = weekly?.some((w) => w.day_of_week === date.getDay());
                    if (blocked) return <Text style={[typography.caption, { color: colors.danger }]}>⚠️ Indisponible ce jour-là.</Text>;
                    if (hasWeekly && !workDay) return <Text style={[typography.caption, { color: colors.warning }]}>⚠️ Ne travaille habituellement pas ce jour-là.</Text>;
                    return null;
                  })()}
                  <LocationField value={place} onChange={setPlace} />
                  <Input label="Message (optionnel)" value={note} onChangeText={setNote} multiline />
                  <Button label="Envoyer la demande de réservation" onPress={submitBooking} loading={createBooking.isPending} />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      ) : null}
      {success ? <Text style={[typography.body, { color: colors.success }]}>Demande envoyée ! Suis son statut dans « Mes réservations ».</Text> : null}
      {error ? <Text style={[typography.body, { color: colors.danger }]}>{error}</Text> : null}

      {pro.equipment.length > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <Text style={[typography.subtitle, { color: colors.text }]}>Matériel répertorié</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            {pro.equipment.map((g) => <Badge key={g} label={g} tone="neutral" />)}
          </View>
        </Card>
      ) : null}

      {(weekly?.length ?? 0) > 0 ? (
        <Card style={{ gap: spacing.xs }}>
          <Text style={[typography.subtitle, { color: colors.text }]}>Horaires habituels</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
            {weekly?.map((w) => (
              <Text key={w.id} style={[typography.body, { color: colors.text }]}>{DAY_LABELS[w.day_of_week]} {w.start_time.slice(0, 5)}–{w.end_time.slice(0, 5)}</Text>
            ))}
          </View>
        </Card>
      ) : null}

      {(portfolio?.length ?? 0) > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Portfolio & références" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
            {portfolio?.map((item) => (
              <View key={item.id} style={{ width: '47%', gap: 4 }}>
                <PortfolioThumbnail item={item} size={150} />
                <Text style={[typography.caption, { color: colors.text }]} numberOfLines={1}>{item.title ?? 'Réalisation'}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      <SocialAccountsBlock accounts={accounts ?? []} />

      {(reviews?.length ?? 0) > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Avis" />
          {reviews?.map((r) => (
            <Card key={r.id} style={{ gap: spacing.xs }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={[typography.bodyStrong, { color: colors.text }]}>{r.profiles?.full_name}</Text>
                <Text style={{ color: '#F5A623' }}>{'★'.repeat(r.rating)}</Text>
              </View>
              {r.comment ? <Text style={[typography.body, { color: colors.textMuted }]}>{r.comment}</Text> : null}
            </Card>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
