import { useRef } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';

// Six digit boxes driven by one hidden text input (works with OS one-time-code autofill).
export function OtpInput({ value, onChange, length = 6 }: { value: string; onChange: (v: string) => void; length?: number }) {
  const { colors, spacing, radius, typography, fonts } = useTheme();
  const inputRef = useRef<TextInput>(null);

  return (
    <Pressable onPress={() => inputRef.current?.focus()}>
      <View style={{ flexDirection: 'row', gap: spacing.sm, justifyContent: 'center' }}>
        {Array.from({ length }).map((_, i) => {
          const char = value[i];
          const active = i === Math.min(value.length, length - 1);
          return (
            <View
              key={i}
              style={{
                width: 48,
                height: 56,
                borderRadius: radius.md,
                backgroundColor: colors.surface,
                borderWidth: 1.5,
                borderColor: active ? colors.primary : colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={[typography.title, { color: colors.text, fontFamily: fonts.bold }]}>{char ?? ''}</Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(t) => onChange(t.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
      />
    </Pressable>
  );
}
