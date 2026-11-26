import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { BackBar } from '@/components/BackBar';
import { Screen } from '@/components/Screen';
import { useTheme } from '@/theme/useTheme';

type Section = { title: string; body: string };

const CHARTER: Section[] = [
  { title: 'Respect et bienveillance', body: 'Chaque créateur, débutant ou confirmé, mérite d’être traité avec respect. Pas de harcèlement, de moqueries ni de propos déplacés, en messagerie comme sur un tournage.' },
  { title: 'Entraide = zéro travail dissimulé', body: 'Une collaboration gratuite ou en échange de visibilité ne cache jamais une demande de travail non rémunéré. Si le projet est rémunéré, il est publié comme tel, par un compte vérifié.' },
  { title: 'Ponctualité et prévenance', body: 'Tu t’engages sur un créneau ? Tiens-le, ou préviens le groupe le plus tôt possible. Les absences répétées sans prévenir peuvent entraîner une restriction du compte.' },
  { title: 'Sécurité sur le lieu de tournage', body: 'L’adresse exacte n’est partagée qu’avec l’équipe confirmée. Privilégie les lieux publics pour une première rencontre et prévois un point de rendez-vous clair.' },
  { title: 'Crédits et droits', body: 'Les contenus créés ensemble sont co-crédités. Ne publie pas le travail d’un autre sans accord, et respecte les conditions convenues (échange de visibilité, rushes partagés...).' },
  { title: 'Signaler un problème', body: 'Un comportement te met mal à l’aise ? Utilise le bouton « Signaler » d’un profil ou d’un projet. Notre équipe examine chaque signalement et l’auteur n’est jamais informé de qui l’a fait.' },
];

const TERMS: Section[] = [
  { title: '1. Objet', body: 'CREW est une plateforme de mise en relation entre créateurs de contenu, et entre créateurs et professionnels de l’image. CREW n’est pas partie aux accords conclus entre utilisateurs.' },
  { title: '2. Compte', body: 'Tu dois fournir des informations exactes et protéger ton mot de passe. Un compte est personnel. Tu peux supprimer ton compte à tout moment depuis les paramètres.' },
  { title: '3. Contenus', body: 'Tu restes propriétaire des contenus que tu publies et nous accordes le droit de les afficher dans l’application. Tu garantis disposer des droits nécessaires sur ces contenus.' },
  { title: '4. Collaborations et prestations', body: 'Les collaborations gratuites ou en échange de visibilité n’impliquent aucun paiement via CREW. Les projets rémunérés et les devis sont conclus directement entre les parties.' },
  { title: '5. Comportements interdits', body: 'Usurpation d’identité, contenus illégaux, harcèlement, démarchage abusif, travail dissimulé présenté comme de l’entraide. Voir la Charte de bienveillance.' },
  { title: '6. Données personnelles', body: 'Nous traitons tes données pour faire fonctionner le service (profil, position floutée, messages). Pour te proposer ta zone, l’app peut estimer ta ville à partir de ton adresse IP via un service tiers (GeoJS) ; tu peux la corriger ou utiliser ton GPS. Tu peux exporter ou supprimer tes données depuis Paramètres > Sécurité & confidentialité.' },
  { title: '7. Modération', body: 'CREW peut restreindre ou suspendre un compte en cas de manquement aux présentes conditions ou à la Charte.' },
];

export default function Legal() {
  const { colors, spacing, typography } = useTheme();
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const isCharter = doc === 'charter';
  const sections = isCharter ? CHARTER : TERMS;

  return (
    <Screen scroll>
      <BackBar title={isCharter ? 'Charte de bienveillance' : "Conditions d'Utilisation"} />
      <Text style={[typography.body, { color: colors.textMuted }]}>
        {isCharter
          ? 'Les règles simples qui gardent la communauté CREW saine, créative et sûre.'
          : 'Version initiale des conditions applicables à l’utilisation de CREW.'}
      </Text>
      <View style={{ gap: spacing.lg }}>
        {sections.map((section) => (
          <View key={section.title} style={{ gap: spacing.xs }}>
            <Text style={[typography.subtitle, { color: colors.text }]}>{section.title}</Text>
            <Text style={[typography.body, { color: colors.textMuted }]}>{section.body}</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}
