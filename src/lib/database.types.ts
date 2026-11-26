// Hand-written to match supabase/migrations/0001_init.sql.
// Regenerate with `supabase gen types typescript` once a project is linked.

export type ExperienceLevel = 'beginner' | 'intermediate' | 'pro';

export type CategoryKind = 'pro' | 'collab' | 'both';
export type PriceUnit = 'hour' | 'day' | 'project' | 'photo' | 'video' | 'from' | 'negotiable';

export type Category = {
  id: string;
  slug: string;
  label: string;
  icon: string;
  kind: CategoryKind;
  created_at: string;
};

export type Profile = {
  id: string;
  full_name: string;
  username: string;
  avatar_url: string | null;
  city: string | null;
  bio: string | null;
  is_pro_mode: boolean;
  is_collab_mode: boolean;
  is_admin: boolean;
  suspended_at: string | null;
  suspended_reason: string | null;
  expo_push_token: string | null;
  instagram_handle: string | null;
  tiktok_handle: string | null;
  intents: string[];
  habitual_availability: string[];
  alerts_opt_in: boolean;
  verification_level: VerificationLevel;
  xp: number;
  privacy_blur_m: 300 | 500 | 1000;
  ghost_until: string | null;
  profile_visibility: 'all' | 'verified';
  is_paused: boolean;
  created_at: string;
  updated_at: string;
};

export type VerificationLevel = 'none' | 'super_creator' | 'pro';

export type ProfessionalProfile = {
  id: string;
  profile_id: string;
  headline: string;
  primary_category_id: string | null;
  secondary_category_ids: string[];
  response_time_minutes: number | null;
  is_available: boolean;
  available_until: string | null;
  equipment: string[];
  insurance_declared: boolean;
  siret: string | null;
  company_name: string | null;
  service_area: string | null;
  travels: boolean;
  created_at: string;
  updated_at: string;
};

export type Service = {
  id: string;
  professional_profile_id: string;
  title: string;
  description: string | null;
  price_amount: number | null;
  price_unit: PriceUnit;
  duration_minutes: number | null;
  tags: string[];
  inclusions: string[];
  delivery_note: string | null;
  created_at: string;
  updated_at: string;
};

export type CreatorProfile = {
  id: string;
  profile_id: string;
  interests: string[];
  preferred_content_types: string[];
  is_available: boolean;
  available_until: string | null;
  experience_level: ExperienceLevel;
  equipment: string[];
  status_message: string | null;
  accepts: string[];
  skills: string[];
  learning: string[];
  min_followers: number;
  created_at: string;
  updated_at: string;
};

// Shapes returned by embedded `.select('*, relation(*)')` queries.
export type ProfessionalProfileWithJoins = ProfessionalProfile & {
  profiles: Profile | null;
  services: Service[];
};

export type CreatorProfileWithJoins = CreatorProfile & {
  profiles: Profile | null;
};

export type Conversation = {
  id: string;
  created_at: string;
};

export type ConversationMember = {
  conversation_id: string;
  profile_id: string;
  joined_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  kind: 'text' | 'system' | 'meeting' | 'invite';
  meta: Record<string, unknown> | null;
  attachment_url: string | null;
  attachment_type: 'image' | 'video' | 'file' | null;
  created_at: string;
};

export type BookingStatus = 'requested' | 'accepted' | 'declined' | 'cancelled' | 'completed';

export type Booking = {
  id: string;
  service_id: string;
  professional_profile_id: string;
  client_id: string;
  requested_date: string;
  requested_time: string | null;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  message: string | null;
  status: BookingStatus;
  created_at: string;
  updated_at: string;
};

export type BookingWithJoins = Booking & {
  services: Service | null;
  professional_profiles: (ProfessionalProfile & { profiles: Profile | null }) | null;
  profiles: Profile | null; // the client
};

export type Review = {
  id: string;
  booking_id: string | null;
  collaboration_id: string | null;
  reviewer_id: string;
  reviewee_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

export type ProfileRating = {
  profile_id: string;
  avg_rating: number;
  review_count: number;
};

export type CollaborationType = 'collaboration' | 'exchange' | 'free' | 'paid' | 'group';
export type CollaborationStatus = 'draft' | 'open' | 'matched' | 'completed' | 'cancelled';
export type ApplicationStatus = 'pending' | 'accepted' | 'declined';

export type Collaboration = {
  id: string;
  creator_id: string;
  category_id: string | null;
  title: string;
  description: string | null;
  collaboration_type: CollaborationType;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  scheduled_date: string | null;
  scheduled_time: string | null;
  budget_amount: number | null;
  status: CollaborationStatus;
  content_format: string | null;
  mood: string | null;
  team_size: number;
  roles_needed: string[];
  experience_level: ExperienceLevel | null;
  equipment_notes: string | null;
  equipment_tags: string[];
  date_option: 'tomorrow' | 'weekend' | 'custom' | null;
  light_slot: 'morning' | 'afternoon' | 'golden_hour' | null;
  duration_minutes: number | null;
  session_format: 'onsite' | 'travel' | 'remote';
  cover_url: string | null;
  accepted_count: number;
  spot_id: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CollaborationWithJoins = Collaboration & {
  profiles: Profile | null;
  categories: Category | null;
};

export type Application = {
  id: string;
  collaboration_id: string;
  applicant_id: string;
  message: string | null;
  status: ApplicationStatus;
  role: string | null;
  equipment: string[];
  showcase_item_ids: string[];
  availability_certified: boolean;
  created_at: string;
};

export type ApplicationWithJoins = Application & {
  profiles: Profile | null;
  collaborations: Collaboration | null;
};

export type WeeklyAvailability = {
  id: string;
  professional_profile_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
};

export type AvailabilityBlock = {
  id: string;
  professional_profile_id: string;
  blocked_date: string;
  reason: string | null;
};

export type MediaType = 'photo' | 'video';

export type PortfolioItem = {
  id: string;
  profile_id: string;
  professional_profile_id: string | null;
  collaboration_id: string | null;
  media_url: string;
  media_type: MediaType;
  title: string | null;
  description: string | null;
  visibility: 'public' | 'crew' | 'private';
  thumbnail_url: string | null;
  duration_seconds: number | null;
  created_at: string;
};

export type PortfolioItemWithJoins = PortfolioItem & {
  profiles: Profile | null;
};

export type UserBlock = {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
};

export type Notification = {
  id: string;
  recipient_id: string;
  type: string;
  title: string;
  body: string | null;
  related_id: string | null;
  read: boolean;
  created_at: string;
};

export type Report = {
  id: string;
  reporter_id: string;
  reported_profile_id: string;
  reason: string;
  details: string | null;
  category: string | null;
  collaboration_id: string | null;
  evidence_paths: string[];
  status: 'pending' | 'reviewing' | 'resolved' | 'dismissed';
  ref_code: string;
  resolution_note: string | null;
  created_at: string;
};

export type Favorite = {
  id: string;
  owner_id: string;
  favorited_profile_id: string | null;
  favorited_collaboration_id: string | null;
  created_at: string;
};

export type FavoriteWithJoins = Favorite & {
  profiles: Profile | null;
  collaborations: Collaboration | null;
  spots: Spot | null;
};


export type SocialPlatform = 'instagram' | 'tiktok' | 'youtube' | 'twitch' | 'portfolio';

export type SocialAccount = {
  id: string;
  profile_id: string;
  platform: SocialPlatform;
  handle: string | null;
  url: string | null;
  followers: number | null;
  engagement_rate: number | null;
  verified: boolean;
  source: 'manual' | 'oauth';
  last_synced_at: string | null;
  show_public: boolean;
};

// One row of the discover_people RPC (Découvrir list + Carte).
export type DiscoverPerson = {
  profile_id: string;
  sub_id: string;
  kind: 'collab' | 'pro';
  full_name: string;
  username: string;
  avatar_url: string | null;
  city: string | null;
  headline: string | null;
  bio: string | null;
  tags: string[];
  experience_level: ExperienceLevel;
  equipment: string[];
  accepts: string[];
  verification_level: VerificationLevel;
  xp: number;
  rating: number | null;
  review_count: number | null;
  price_from: number | null;
  services_count: number;
  is_available: boolean;
  available_until: string | null;
  has_upcoming_booking: boolean;
  distance_km: number | null;
  latitude: number | null;
  longitude: number | null;
  /** Habitual availability slots chosen at onboarding ('weekends' | 'weekdays' | 'evenings'). */
  habitual: string[];
  /** Last time the position was refreshed (live position while available). */
  seen_at: string | null;
};

export type Spot = {
  id: string;
  name: string;
  description: string | null;
  ambiance: string | null;
  zone: string | null;
  address: string | null;
  latitude: number;
  longitude: number;
  best_light: string | null;
  crowd: 'calm' | 'moderate' | 'busy' | null;
  transit: string | null;
  cover_url: string | null;
  is_official: boolean;
  avg_rating: number | null;
  review_count: number;
  distance_km?: number;
  active_projects?: number;
};

export type SpotPhoto = { id: string; spot_id: string; url: string; caption: string | null };
export type SpotReview = { id: string; spot_id: string; reviewer_id: string; rating: number; comment: string | null; created_at: string };

export type Badge = { slug: string; label: string; description: string | null; icon: string };

export type Challenge = {
  id: string;
  slug: string;
  kind: 'featured' | 'quick';
  title: string;
  description: string | null;
  level: ExperienceLevel;
  reward_xp: number;
  badge_slug: string | null;
  cover_url: string | null;
  ends_at: string | null;
  participants_count: number;
};

export type ChallengeEntry = {
  id: string;
  challenge_id: string;
  profile_id: string;
  partner_id: string | null;
  video_url: string | null;
  status: 'joined' | 'submitted' | 'validated' | 'rejected';
  created_at: string;
};

export type AcademyGuide = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  level: ExperienceLevel;
  duration_min: number;
  category: string;
  reward_xp: number;
  author_name: string;
};

export type FeaturedFormat = { id: string; title: string; tag: string; aspect: string; note: string | null; sort: number };

export type CollaborationLogistics = {
  collaboration_id: string;
  meeting_name: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  transit_note: string | null;
  meeting_at: string | null;
  schedule: { time: string; title: string; note?: string; highlight?: boolean }[];
};

export type CollaborationTask = {
  id: string;
  collaboration_id: string;
  assignee_id: string | null;
  equipment: string;
  note: string | null;
  done: boolean;
};

export type ConversationRow = {
  conversation_id: string;
  collaboration_id: string | null;
  title: string | null;
  other_profile_id: string | null;
  other_full_name: string | null;
  other_username: string | null;
  other_avatar_url: string | null;
  member_count: number;
  last_message: string | null;
  last_message_kind: string | null;
  last_message_at: string | null;
  unread_count: number;
};

export type QuoteStatus = 'requested' | 'quoted' | 'accepted' | 'declined' | 'cancelled';

export type Quote = {
  id: string;
  professional_profile_id: string;
  client_id: string;
  service_id: string | null;
  title: string;
  description: string | null;
  period_start: string | null;
  period_end: string | null;
  delivery_format: string | null;
  budget_amount: number | null;
  status: QuoteStatus;
  quoted_amount: number | null;
  quote_note: string | null;
  valid_until: string | null;
  created_at: string;
};

export type VerificationRequest = {
  id: string;
  profile_id: string;
  kind: 'super_creator' | 'pro';
  siret: string | null;
  company_name: string | null;
  document_path: string | null;
  notes: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reviewer_note: string | null;
  created_at: string;
};
