import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet } from 'react-native';

import { RowSeparator } from '@/components/row-separator';
import { SettingsRow } from '@/components/settings-row';
import { ThemedText } from '@/components/themed-text';
import { ScrollBottomInset, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { searchCities } from '@/lib/cities';
import { zoneName } from '@/lib/geo';
import { haptics } from '@/lib/haptics';
import { setPreference, usePreference, type City } from '@/lib/preferences';

/**
 * Whose sun and sky the app draws. The phone's time zone answers until this does, so its city is
 * the first row, and choosing it again undoes the choice.
 */
export default function CityScreen() {
  const theme = useTheme();
  const router = useRouter();
  const chosen = usePreference('city');
  const [query, setQuery] = useState('');
  const matches = searchCities(query);
  const zone = zoneName();
  const searching = query.trim().length >= 2;

  const choose = (city: City | null) => {
    haptics.selection();
    setPreference('city', city);
    router.back();
  };

  return (
    <>
      <Stack.SearchBar
        placeholder="Search cities"
        autoCapitalize="words"
        hideWhenScrolling={false}
        onChangeText={(e) => setQuery(e.nativeEvent.text)}
        tintColor={theme.accent}
        textColor={theme.text}
        hintTextColor={theme.textSecondary}
        headerIconColor={theme.textSecondary}
      />
      <FlatList
        style={{ backgroundColor: theme.background }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        data={matches}
        keyExtractor={(city) => `${city.name}|${city.lat}|${city.lon}`}
        ItemSeparatorComponent={RowSeparator}
        renderItem={({ item: { name, country, lat, lon } }) => (
          <SettingsRow label={name} sublabel={country || undefined} onPress={() => choose({ name, lat, lon })} />
        )}
        ListHeaderComponent={
          searching ? undefined : (
            <>
              <SettingsRow
                label={zone ? `${zone}, from your time zone` : 'From your time zone'}
                value={chosen ? undefined : 'Now'}
                onPress={() => choose(null)}
              />
              {chosen ? (
                <>
                  <RowSeparator />
                  <SettingsRow label={chosen.name} value="Now" onPress={() => router.back()} />
                </>
              ) : null}
            </>
          )
        }
        ListEmptyComponent={
          searching ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.none}>
              No city by that name with 50,000 people or more. The nearest one that has will do.
            </ThemedText>
          ) : undefined
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: ScrollBottomInset + Spacing.four },
  none: { padding: Spacing.three },
});
