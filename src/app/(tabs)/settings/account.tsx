import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppScreen } from '@/components/app-screen';
import { Avatar } from '@/components/avatar';
import { SettingsRow } from '@/components/settings-row';
import { SettingsSection } from '@/components/settings-section';
import { ThemedText } from '@/components/themed-text';
import { useToast } from '@/components/toast';
import { ANALYTICS_EVENTS } from '@/constants/analytics';
import { Pressed, Spacing } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useAvatar } from '@/hooks/use-avatar';
import { useResetProgress } from '@/hooks/use-day-record';
import { confirmDestructive } from '@/lib/alerts';
import { analytics } from '@/lib/analytics';
import { describeUser, hasPassword } from '@/lib/identity';

/** Who is signed in, and everything that can be done to the account, one row down from Settings so
 *  that the two acts nobody can undo are not on the screen people come to for the haptics switch. */
export default function AccountScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user, signOut, deleteAccount } = useAuth();
  const resetProgress = useResetProgress();
  const avatar = useAvatar();
  const [deleting, setDeleting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const { name, email, monogram } = describeUser(user);

  const openPhoto = () => router.navigate('/settings/photo');

  // Sign-out asks first: a mis-tap would otherwise dump the user straight to the sign-in screen.
  // Not destructive — plain buttons. A failed one must say so, not vanish into an unhandled
  // rejection leaving the user parked here with no feedback.
  const confirmSignOut = () =>
    Alert.alert('Sign out', 'You can sign back in anytime.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        onPress: () =>
          void signOut().catch(() => toast.show('Could not sign out. Check your connection.', 'danger')),
      },
    ]);

  const runReset = async () => {
    if (!user) return;
    setResetting(true);
    try {
      await resetProgress();
      void analytics.track(ANALYTICS_EVENTS.PROGRESS_RESET);
      setResetting(false);
      // Habits and stacks are untouched; the Habits/Progress tabs refetch on focus,
      // so they show a clean slate on return. A quiet toast confirms — no blocking dialog needed.
      toast.show('Progress reset. Your habits and stacks are untouched.', 'success');
    } catch {
      setResetting(false);
      toast.show('Could not reset progress. Check your connection.', 'danger');
    }
  };

  const confirmReset = () =>
    confirmDestructive({
      title: 'Reset progress',
      message:
        'This permanently deletes all your completion history, every check-off, for a fresh start. Your habits and stacks stay. This can’t be undone.',
      confirmLabel: 'Reset',
      onConfirm: () => void runReset(),
    });

  const runDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      // On success the auth gate navigates away, unmounting this screen.
    } catch {
      setDeleting(false);
      Alert.alert('Could not delete account', 'Please check your connection and try again.');
    }
  };

  const confirmDelete = () =>
    confirmDestructive({
      title: 'Delete account',
      message:
        'This permanently deletes your account and your photo, with all your habits, stacks, to-dos and progress. This can’t be undone.',
      onConfirm: () => void runDelete(),
    });

  return (
    <AppScreen contentStyle={styles.content}>
      <View style={styles.identity}>
        {/* Pressing your own photo is how it is changed everywhere else, so it answers. The row
            below says it in words, and is the one a screen reader is given. */}
        <Pressable accessible={false} onPress={openPhoto} style={({ pressed }) => pressed && styles.pressed}>
          <Avatar url={avatar.url} cacheKey={avatar.path} monogram={monogram} />
        </Pressable>
        <View style={styles.identityText}>
          <ThemedText type="defaultSemiBold">{name}</ThemedText>
          {email ? (
            <ThemedText type="small" themeColor="textSecondary">
              {email}
            </ThemedText>
          ) : null}
        </View>
      </View>

      <SettingsSection>
        <SettingsRow icon="photo" label={avatar.path ? 'Change photo' : 'Add a photo'} onPress={openPhoto} showChevron />
        {hasPassword(user) ? (
          <SettingsRow
            icon="lock"
            label="Change password"
            onPress={() => router.navigate('/settings/change-password')}
            showChevron
          />
        ) : null}
        <SettingsRow icon="signOut" label="Sign out" onPress={confirmSignOut} />
      </SettingsSection>

      {/* No "Danger zone" heading: the red rows carry the warning themselves. */}
      <SettingsSection>
        <SettingsRow icon="reset" label="Reset progress" destructive busy={resetting} onPress={confirmReset} />
        <SettingsRow icon="delete" label="Delete account" destructive busy={deleting} onPress={confirmDelete} />
      </SettingsSection>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.four },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.two },
  identityText: { flex: 1, gap: Spacing.half },
  pressed: { opacity: Pressed.dim },
});
