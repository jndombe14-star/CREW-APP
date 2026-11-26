import { Image, StyleSheet } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import type { PortfolioItem } from '@/lib/database.types';

type Props = {
  item: PortfolioItem;
  /** Square size in px, or 'fill' to cover the parent (the parent sets the aspect ratio). */
  size?: number | 'fill';
};

export function PortfolioThumbnail({ item, size = 100 }: Props) {
  if (item.media_type === 'video') {
    return <VideoThumbnail uri={item.media_url} size={size} />;
  }

  return <Image source={{ uri: item.media_url }} style={[size === 'fill' ? styles.fill : styles.media, size === 'fill' ? null : { width: size, height: size }]} />;
}

function VideoThumbnail({ uri, size }: { uri: string; size: number | 'fill' }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={[size === 'fill' ? styles.fill : styles.media, size === 'fill' ? null : { width: size, height: size }]}
      nativeControls={false}
      contentFit="cover"
    />
  );
}

const styles = StyleSheet.create({
  media: {
    borderRadius: 8,
  },
  fill: { width: '100%', height: '100%' },
});
