import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { useTheme } from '@/theme/useTheme';

// Free-text tags: type, press add/enter, tap a tag to remove it.
export function TagInput({ label, placeholder, tags, onChange }: { label: string; placeholder?: string; tags: string[]; onChange: (tags: string[]) => void }) {
  const { colors, spacing, radius, typography } = useTheme();
  const [text, setText] = useState('');

  const add = () => {
    const value = text.trim();
    if (value && !tags.includes(value)) onChange([...tags, value]);
    setText('');
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <Input
        label={label}
        placeholder={placeholder}
        value={text}
        onChangeText={setText}
        onSubmitEditing={add}
        right={
          <Pressable onPress={add} hitSlop={8}>
            <Icon name="add-circle" size={26} color={colors.primary} />
          </Pressable>
        }
      />
      {tags.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {tags.map((t) => (
            <Pressable
              key={t}
              onPress={() => onChange(tags.filter((x) => x !== t))}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.secondarySoft, borderRadius: radius.full, paddingVertical: 4, paddingHorizontal: spacing.sm }}
            >
              <Text style={[typography.label, { color: colors.secondary }]}>{t}</Text>
              <Icon name="close" size={12} color={colors.secondary} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
