import { useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation } from '@tanstack/react-query';
import { DateField } from '@/components/DateField';
import { Input } from '@/components/Input';
import { LocationField, type LocationValue } from '@/components/LocationField';
import { MIcon } from '@/components/MIcon';
import { PortfolioThumbnail } from '@/components/PortfolioThumbnail';
import { ProfileMenu } from '@/components/ProfileMenu';
import { StHeader } from '@/components/st/StHeader';
import { useAvailabilityBlocks, useWeeklyAvailability } from '@/features/availability/useAvailability';
import { useCreateBooking } from '@/features/bookings/useCreateBooking';
import { useProfileBadges, useProfileStats, usePublicPortfolio, useSocialAccounts } from '@/features/profile-detail/useProfileExtras';
import { useProProfileDetail } from '@/features/profile-detail/useProProfileDetail';
import { useProfileRating, useReviewsForProfile } from '@/features/reviews/useReviews';
import { isAvailableNow, timeAgo } from '@/lib/format';
import { levelFor } from '@/lib/levels';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/useTheme';

const DAY_LABELS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
const UNIT_LABEL: Record<string, string> = { hour: '/ heure', day: '/ jour', project: '/ projet', photo: '/ photo', video: '/ vidéo', from: 'à partir de', negotiable: 'à négocier' };
const PLATFORM: Record<string, { label: string; icon: string; bg: string }> = {
  instagram: { label: 'Instagram', icon: 'photo_camera', bg: '#B61B00' },
  tiktok: { label: 'TikTok', icon: 'music_note', bg: '#131B2E' },
  youtube: { label: 'YouTube', icon: 'smart_display', bg: '#BA1A1A' },
  twitch: { label: 'Twitch', icon: 'videocam', bg: '#4648D4' },
  portfolio: { label: 'Portfolio', icon: 'link', bg: '#00628D' },
};

const toDateString = (d: Date) => d.toISOString().slice(0, 10);
const toTimeString = (d: Date) => d.toTimeString().slice(0, 5);

export default function ProProfileDetail() {
  const { colors, st, shadows } = useTheme();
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

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StHeader title="Profil Créateur" back />
        <ActivityIndicator color={colors.primary} style={{ marginTop: st.space.xl }} />
      </View>
    );
  }
  if (!pro || !pro.profiles) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StHeader title="Profil Créateur" back />
        <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant, padding: st.gutter }]}>Profil introuvable.</Text>
      </View>
    );
  }

  const profile = pro.profiles;
  const mine = myId === profile.id;
  const available = isAvailableNow(pro.is_available, pro.available_until);
  const verified = profile.verification_level === 'pro';
  const lvl = levelFor(profile.xp ?? 0);
  const first = profile.full_name.split(' ')[0];
  const prices = (pro.services ?? []).filter((s) => s.price_amount && s.price_unit !== 'negotiable').map((s) => Number(s.price_amount));
  const from = prices.length ? Math.min(...prices) : null;
  const shared = (accounts ?? []).filter((a) => a.show_public || mine);
  const share = () => Share.share({ message: `Découvre ${profile.full_name} (@${profile.username}) sur CREW !` }).catch(() => undefined);
  const quote = (serviceId?: string) => router.push({ pathname: '/quotes/new', params: serviceId ? { proId: pro.id, serviceId } : { proId: pro.id } });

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

  const Sheet = ({ children, style }: { children: React.ReactNode; style?: object }) => (
    <View style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius['2xl'], padding: st.space.md, gap: st.space.sm }, shadows.card, style]}>{children}</View>
  );
  const InfoRow = ({ icon, color, bg, title, text }: { icon: string; color: string; bg: string; title: string; text: string }) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.sm, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
        <MIcon name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{title}</Text>
        <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>{text}</Text>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StHeader title="Profil Créateur" back actions={[{ icon: 'share', onPress: share }]} extra={!mine ? <ProfileMenu profileId={profile.id} name={profile.full_name} /> : undefined} />
      <ScrollView contentContainerStyle={{ padding: st.gutter, gap: st.space.md, paddingBottom: 150 }} showsVerticalScrollIndicator={false}>
        {/* hero */}
        <Sheet>
          <View style={{ flexDirection: 'row', gap: st.space.md }}>
            <View style={{ width: 84, height: 84 }}>
              <View style={{ width: 84, height: 84, borderRadius: 42, overflow: 'hidden', backgroundColor: colors.secondaryFixed, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.surfaceLowest }}>
                {profile.avatar_url ? <Image source={{ uri: profile.avatar_url }} style={{ width: 84, height: 84 }} /> : <Text style={[st.type.headlineMd, { color: colors.onSecondaryFixed }]}>{profile.full_name.charAt(0)}</Text>}
              </View>
              {verified ? (
                <View style={{ position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: colors.secondary, borderWidth: 2, borderColor: colors.surfaceLowest, alignItems: 'center', justifyContent: 'center' }}>
                  <MIcon name="verified" size={16} color="#FFF" />
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>{profile.full_name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <View style={{ backgroundColor: verified ? colors.secondary : colors.surfaceHigh, borderRadius: st.radius.full, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text style={[st.type.labelSm, { color: verified ? '#FFF' : colors.onSurfaceVariant }]}>{verified ? 'PRO CERTIFIÉ' : 'PRO'}</Text>
                </View>
                <Text style={[st.type.labelMd, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_500Medium' }]}>@{profile.username}</Text>
              </View>
              <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>{pro.headline}</Text>
              {pro.service_area || profile.city ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MIcon name="location_on" size={15} color={colors.tertiary} />
                  <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant, flex: 1 }]} numberOfLines={2}>
                    {pro.service_area ?? profile.city}
                    {pro.travels ? ' • Déplacements possibles' : ''}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
          {profile.bio && profile.bio !== pro.headline ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>{profile.bio}</Text> : null}

          {shared.length > 0 ? (
            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, textTransform: 'uppercase', letterSpacing: 0.6 }]}>Réseaux & créations</Text>
                <Text style={[st.type.labelSm, { color: colors.tertiary }]}>{shared.length} compte{shared.length > 1 ? 's' : ''} lié{shared.length > 1 ? 's' : ''}</Text>
              </View>
              {shared.map((a) => {
                const p = PLATFORM[a.platform] ?? PLATFORM.portfolio;
                return (
                  <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: 8 }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
                      <MIcon name={p.icon} size={18} color="#FFF" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={1}>{a.handle ?? p.label}</Text>
                      <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]} numberOfLines={1}>
                        {a.verified ? 'Compte certifié' : 'Lien manuel'}
                        {a.followers != null ? ` · ${a.followers.toLocaleString('fr-FR')} abonnés (déclaré)` : ''}
                      </Text>
                    </View>
                    {a.url ? (
                      <Pressable onPress={() => Linking.openURL(a.url as string)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.lg, paddingHorizontal: 10, paddingVertical: 6 }}>
                        <Text style={[st.type.labelSm, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>{p.label}</Text>
                        <MIcon name="open_in_new" size={12} color={colors.onSurface} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : null}
        </Sheet>

        {/* trust */}
        <InfoRow icon={verified ? 'verified_user' : 'shield'} color={verified ? colors.secondary : colors.outline} bg={verified ? colors.secondaryFixed : colors.surfaceContainer} title={verified ? 'PRO Vérifié' : 'Profil PRO non vérifié'} text={verified ? `SIRET & identité juridique contrôlés${pro.company_name ? ` · ${pro.company_name}` : ''}` : "Aucune vérification d'entreprise pour le moment."} />
        <InfoRow icon="military_tech" color={colors.primary} bg={colors.primaryFixed} title={`${profile.xp ?? 0} XP CREW • Niveau ${lvl.level} ${lvl.name}`} text={(badges?.length ?? 0) > 0 ? badges!.map((b) => `${b.icon} ${b.label}`).join(' · ') : 'Gagne de l’XP en tournant et en partageant des spots.'} />
        {pro.insurance_declared ? <InfoRow icon="shield" color={colors.tertiary} bg={colors.tertiaryFixed} title="Assurance matériel déclarée" text="Responsabilité civile professionnelle déclarée par le prestataire." /> : null}

        {/* honest numbers */}
        <View style={{ flexDirection: 'row', gap: st.space.xs }}>
          {[
            [rating ? `${Number(rating.avg_rating).toFixed(1)} ★` : '—', rating ? `${rating.review_count} avis vérifiés` : "Pas encore d'avis"],
            [String(pro.services?.length ?? 0), 'Services'],
            [String(stats?.collabs_completed ?? 0), 'Collabs livrées'],
          ].map(([v, l]) => (
            <View key={l} style={[{ flex: 1, backgroundColor: colors.surfaceLowest, borderRadius: st.radius.xl, paddingVertical: st.space.sm, alignItems: 'center', gap: 2 }, shadows.card]}>
              <Text style={[st.type.headlineMd, { color: colors.tertiary }]}>{v}</Text>
              <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_500Medium', textAlign: 'center' }]}>{l}</Text>
            </View>
          ))}
        </View>

        {available ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: st.space.xs, backgroundColor: colors.primaryFixed, borderRadius: st.radius.xl, padding: st.space.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary }} />
            <View style={{ flex: 1 }}>
              <Text style={[st.type.labelSm, { color: colors.primary, textTransform: 'uppercase' }]}>Disponibilité immédiate</Text>
              <Text style={[st.type.bodySm, { color: colors.onSurface }]}>Répond aux demandes en ce moment.</Text>
            </View>
          </View>
        ) : null}

        {!mine ? (
          <View style={{ flexDirection: 'row', gap: st.space.xs }}>
            <Pressable onPress={() => quote()} style={[{ flex: 1, height: 48, borderRadius: st.radius.xl, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }, shadows.floating]}>
              <MIcon name="request_quote" size={18} color={colors.primaryText} />
              <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Demander un devis</Text>
            </Pressable>
            <Pressable onPress={() => contact.mutate()} style={{ flex: 1, height: 48, borderRadius: st.radius.xl, backgroundColor: colors.secondaryFixed, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: contact.isPending ? 0.6 : 1 }}>
              <MIcon name="chat_bubble_outline" size={18} color={colors.secondary} />
              <Text style={[st.type.labelLg, { color: colors.onSecondaryFixed, fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={1}>Contacter {first}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* catalogue */}
        {(pro.services?.length ?? 0) > 0 ? (
          <View style={{ gap: st.space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Catalogue de Services PRO</Text>
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Tarifs indicatifs, devis personnalisé sur demande</Text>
              </View>
              <View style={{ backgroundColor: colors.tertiaryFixed, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={[st.type.labelSm, { color: colors.onTertiaryFixed }]}>{pro.services.length} formule{pro.services.length > 1 ? 's' : ''}</Text>
              </View>
            </View>
            {pro.services.map((s) => (
              <Sheet key={s.id} style={{ gap: 10 }}>
                {s.tags.length > 0 ? (
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {s.tags.map((t, i) => (
                      <View key={t} style={{ backgroundColor: i === 0 ? colors.secondaryFixed : colors.surfaceHigh, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
                        <Text style={[st.type.labelSm, { color: i === 0 ? colors.onSecondaryFixed : colors.onSurfaceVariant }]}>{t}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>{s.title}</Text>
                {s.description ? <Text style={[st.type.bodyMd, { color: colors.onSurfaceVariant }]}>{s.description}</Text> : null}
                {s.inclusions.map((inc) => (
                  <View key={inc} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    <MIcon name="check_circle" size={16} color={colors.tertiary} />
                    <Text style={[st.type.bodyMd, { color: colors.onSurface, flex: 1 }]}>{inc}</Text>
                  </View>
                ))}
                {s.delivery_note ? <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Livraison : {s.delivery_note}</Text> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 }}>
                  <View>
                    <Text style={[st.type.labelSm, { color: colors.primary, textTransform: 'uppercase' }]}>Tarif indicatif</Text>
                    <Text style={[st.type.headlineMd, { color: colors.onSurface }]}>
                      {s.price_amount ? `${Math.round(Number(s.price_amount))} €` : 'Sur devis'} <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>{UNIT_LABEL[s.price_unit]}</Text>
                    </Text>
                  </View>
                  {!mine ? (
                    <Pressable onPress={() => quote(s.id)} style={[{ height: 40, paddingHorizontal: 14, borderRadius: st.radius.xl, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', gap: 6 }, shadows.card]}>
                      <Text style={[st.type.labelMd, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Demander un devis</Text>
                      <MIcon name="arrow_forward" size={16} color={colors.primaryText} />
                    </Pressable>
                  ) : null}
                </View>
                {!mine ? (
                  <Pressable onPress={() => setBookingFor(bookingFor === s.id ? null : s.id)} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 40, borderRadius: st.radius.xl, backgroundColor: colors.surfaceHigh }}>
                    <MIcon name="event" size={16} color={colors.onSurface} />
                    <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{bookingFor === s.id ? 'Annuler la réservation' : 'Réserver directement'}</Text>
                  </Pressable>
                ) : null}

                {bookingFor === s.id ? (
                  <View style={{ gap: st.space.sm }}>
                    <DateField label="Date" mode="date" value={date} onChange={setDate} minimumDate={new Date()} />
                    <DateField label="Heure (optionnel)" mode="time" value={time} onChange={setTime} />
                    {(() => {
                      if (!date) return null;
                      const blocked = blocks?.some((b) => b.blocked_date === toDateString(date));
                      const hasWeekly = (weekly?.length ?? 0) > 0;
                      const workDay = weekly?.some((w) => w.day_of_week === date.getDay());
                      if (blocked) return <Text style={[st.type.bodySm, { color: colors.danger }]}>⚠️ Indisponible ce jour-là.</Text>;
                      if (hasWeekly && !workDay) return <Text style={[st.type.bodySm, { color: colors.warning }]}>⚠️ Ne travaille habituellement pas ce jour-là.</Text>;
                      return null;
                    })()}
                    <LocationField value={place} onChange={setPlace} />
                    <Input label="Message (optionnel)" value={note} onChangeText={setNote} multiline />
                    <Pressable onPress={submitBooking} style={{ height: 48, borderRadius: st.radius.xl, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', opacity: createBooking.isPending ? 0.6 : 1 }}>
                      <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Envoyer la demande de réservation</Text>
                    </Pressable>
                  </View>
                ) : null}
              </Sheet>
            ))}
            {success ? <Text style={[st.type.bodyMd, { color: colors.success }]}>Demande envoyée ! Suis son statut dans « Mes réservations ».</Text> : null}
            {error ? <Text style={[st.type.bodyMd, { color: colors.danger }]}>{error}</Text> : null}

            <View style={{ flexDirection: 'row', gap: st.space.xs, backgroundColor: colors.secondaryFixed, borderRadius: st.radius.xl, padding: st.space.sm }}>
              <MIcon name="gavel" size={20} color={colors.secondary} />
              <Text style={[st.type.bodySm, { color: colors.onSecondaryFixed, flex: 1 }]}>
                <Text style={{ fontFamily: 'PlusJakartaSans_700Bold' }}>Conformité légale CREW : </Text>
                la plateforme met en relation des créateurs vérifiés. Les devis, facturations et la TVA sont gérés directement entre les parties ; CREW n’est pas partie aux accords.
              </Text>
            </View>
          </View>
        ) : null}

        {/* gear */}
        {pro.equipment.length > 0 ? (
          <Sheet>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MIcon name="videocam" size={20} color={colors.primary} />
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Matériel Répertorié{pro.insurance_declared ? ' & Assuré' : ''}</Text>
              </View>
              <View style={{ backgroundColor: colors.surfaceHigh, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant }]}>Prêt à tourner</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.sm }}>
              {pro.equipment.map((g) => (
                <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: '45%' }}>
                  <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary }} />
                  <Text style={[st.type.bodyMd, { color: colors.onSurface }]}>{g}</Text>
                </View>
              ))}
            </View>
          </Sheet>
        ) : null}

        {(weekly?.length ?? 0) > 0 ? (
          <Sheet>
            <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Horaires habituels</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: st.space.sm }}>
              {weekly?.map((w) => (
                <View key={w.id} style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius.lg, paddingHorizontal: 10, paddingVertical: 6 }}>
                  <Text style={[st.type.labelMd, { color: colors.onSurface }]}>{DAY_LABELS[w.day_of_week]} {w.start_time.slice(0, 5)}–{w.end_time.slice(0, 5)}</Text>
                </View>
              ))}
            </View>
          </Sheet>
        ) : null}

        {/* portfolio */}
        {(portfolio?.length ?? 0) > 0 ? (
          <View style={{ gap: st.space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Portfolio Pro & Références</Text>
                <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]}>Dernières réalisations livrées sur CREW</Text>
              </View>
              <View style={{ backgroundColor: colors.tertiaryFixed, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                <Text style={[st.type.labelSm, { color: colors.onTertiaryFixed }]}>{portfolio?.length} projet{(portfolio?.length ?? 0) > 1 ? 's' : ''}</Text>
              </View>
            </View>
            {portfolio?.map((item) => (
              <View key={item.id} style={[{ backgroundColor: colors.surfaceLowest, borderRadius: st.radius['2xl'], overflow: 'hidden' }, shadows.card]}>
                <View style={{ aspectRatio: 16 / 10, backgroundColor: colors.surfaceContainer }}>
                  <PortfolioThumbnail item={item} size="fill" />
                  <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 80 }}>
                    {[0.04, 0.1, 0.2, 0.34, 0.5].map((o, i) => (
                      <View key={i} style={{ flex: 1, backgroundColor: `rgba(19,27,46,${o})` }} />
                    ))}
                  </View>
                  {item.collaboration_id ? (
                    <View style={{ position: 'absolute', left: 10, bottom: 10, backgroundColor: colors.primary, borderRadius: st.radius.full, paddingHorizontal: 10, paddingVertical: 4 }}>
                      <Text style={[st.type.labelSm, { color: '#FFF' }]}>Collab CREW</Text>
                    </View>
                  ) : null}
                </View>
                <View style={{ padding: st.space.sm, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={[st.type.headlineSm, { color: colors.onSurface, flex: 1 }]} numberOfLines={2}>{item.title ?? 'Réalisation'}</Text>
                    <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{new Date(item.created_at).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })}</Text>
                  </View>
                  {item.description ? <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]} numberOfLines={2}>{item.description}</Text> : null}
                  {item.portfolio_credits.length > 0 ? (
                    <Text style={[st.type.labelSm, { color: colors.secondary, fontFamily: 'PlusJakartaSans_600SemiBold' }]}>Collab avec {item.portfolio_credits.map((c) => `@${c.profiles?.username}`).join(' · ')}</Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {(reviews?.length ?? 0) > 0 ? (
          <Sheet>
            <Text style={[st.type.headlineSm, { color: colors.onSurface }]}>Avis clients</Text>
            {reviews?.map((r) => {
              const rv = r.profiles as unknown as { full_name: string; avatar_url: string | null } | null;
              return (
                <View key={r.id} style={{ backgroundColor: colors.surfaceLow, borderRadius: st.radius.xl, padding: st.space.sm, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={[st.type.labelLg, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]}>{rv?.full_name}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <MIcon name="star" size={14} color="#F59E0B" />
                      <Text style={[st.type.labelSm, { color: colors.onSurface }]}>{r.rating}/5</Text>
                    </View>
                  </View>
                  {r.comment ? <Text style={[st.type.bodyMd, { color: colors.onSurface, fontStyle: 'italic' }]}>« {r.comment} »</Text> : null}
                  <Text style={[st.type.labelSm, { color: colors.onSurfaceVariant, fontFamily: 'PlusJakartaSans_400Regular' }]}>{timeAgo(r.created_at)}</Text>
                </View>
              );
            })}
          </Sheet>
        ) : null}
      </ScrollView>

      {/* fixed bar */}
      <View style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: st.space.sm, backgroundColor: colors.background, paddingHorizontal: st.gutter, paddingTop: st.space.sm, paddingBottom: st.space.md }, shadows.floating]}>
        <View style={{ flex: 1 }}>
          <Text style={[st.type.labelMd, { color: colors.onSurface, fontFamily: 'PlusJakartaSans_700Bold' }]} numberOfLines={1}>{profile.full_name}</Text>
          <Text style={[st.type.bodySm, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
            {from ? `Dès ${Math.round(from)} €` : 'Sur devis'}
            {available ? ' • Dispo maintenant' : ''}
          </Text>
        </View>
        {mine ? (
          <Pressable onPress={() => router.push('/profile-edit/pro')} style={{ height: 48, paddingHorizontal: 18, borderRadius: st.radius.xl, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MIcon name="edit" size={18} color={colors.primaryText} />
            <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Gérer mon profil PRO</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => quote()} style={[{ height: 48, paddingHorizontal: 18, borderRadius: st.radius.xl, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', gap: 8 }, shadows.floating]}>
            <MIcon name="request_quote" size={18} color={colors.primaryText} />
            <Text style={[st.type.labelLg, { color: colors.primaryText, fontFamily: 'PlusJakartaSans_700Bold' }]}>Demander un devis</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
