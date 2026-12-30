import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { AppIconBadge } from '@/components/app-icon-badge';
import { closeOptions, closeToolbar } from '@/components/form-header-actions';
import { SkyStack } from '@/components/sky-stack';
import { useAuth } from '@/hooks/use-auth';
import { DayRecordProvider } from '@/hooks/use-day-record';
import { HabitsProvider } from '@/hooks/use-habits';
import { TasksProvider } from '@/hooks/use-tasks';
import { useTheme } from '@/hooks/use-theme';
import { formSheetOptions, modalHeaderOptions, transparentScreen } from '@/lib/header-options';
import { subscribeToUpdateTaps } from '@/lib/notifications';
import { WidgetSync } from '@/widgets/widget-sync';

// A screen opened straight from a link (a sheet or a pushed record) still gets the day under it, so
// its back/close always has somewhere to land.
export const unstable_settings = { anchor: 'habits/index' };

/**
 * The signed-in app: one screen, the day, and everything else opened over it from its header or its
 * rows and closed back to it.
 *
 * One flat stack on purpose: a widget tap goes to the day by popping to it, whatever is open above.
 *
 * `TasksProvider` nests inside `HabitsProvider`: the day itself (viewDate, today, the midnight
 * rollover) and the habits state a closing day is judged against both live in the habits provider,
 * so tasks has to sit underneath to read them.
 *
 * `DayRecordProvider` sits right under the habits one: each reachable day's completion, for the week
 * bar and the month's orbit in the header, read once and then kept current from the viewed day's own
 * sets.
 */
export default function AppLayout() {
  const { user } = useAuth();
  return (
    <HabitsProvider key={user?.id}>
      <DayRecordProvider>
        <TasksProvider>
          <Screens />
          <AppIconBadge />
          <WidgetSync />
        </TasksProvider>
      </DayRecordProvider>
    </HabitsProvider>
  );
}

/**
 * `headerLargeTitleEnabled` is set per-screen (on the day, in its body), not here — leaving it in
 * `screenOptions` would give the pushed modal a phantom large-title block.
 */
function Screens() {
  const theme = useTheme();
  const router = useRouter();
  const close = () => router.back();

  // Tapping a lunar update opens Progress: the banner is about the month, and that is where the
  // month is drawn. Here and not in the root layout: a tap that starts the app is read as soon as
  // this subscribes, and the entry route's own move to the day would then land on top of Progress.
  useEffect(() => subscribeToUpdateTaps(() => router.navigate('/habits/progress')), [router]);

  return (
    <SkyStack>
      {/* Transparent so the fixed sky behind the stack shows through the (transparent) list. */}
      <Stack.Screen name="habits/index" options={transparentScreen} />
      {/* Settings, from the header. It comes up over the day like Progress does, and is a stack of
          its own, so its pages push inside it and the bars are theirs. */}
      <Stack.Screen name="settings" options={{ ...modalHeaderOptions(theme), headerShown: false }} />
      {/* The "+" fork: four things you can start, repeating or one-off — a compact form sheet whose
          rows name the noun each one makes. */}
      <Stack.Screen name="habits/add-menu" options={formSheetOptions(theme)} />
      {/* Add a stack: your own, or a ready-made one anchored to a moment the day already has — a
          native modal sheet with a left-aligned Close, like Discover ("Add a habit") beside it. */}
      <Stack.Screen
        name="habits/stack-library"
        options={{ ...modalHeaderOptions(theme), title: 'Add a stack', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* Add an act: search/filter the curated Sunnah library or create your own — a native
          modal sheet, with a native search bar and a left-aligned Close; the chips lead the list.
          The screen titles itself ("Add a habit", or "Add an act" with a `stackId`); this is
          the same words as the fallback, so the bar never flashes the route's name first. */}
      <Stack.Screen
        name="habits/discover"
        options={{ ...modalHeaderOptions(theme), title: 'Add a habit', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* New / edit habit — a native modal sheet; Cancel/Save live in its nav bar. */}
      <Stack.Screen name="habits/editor" options={modalHeaderOptions(theme)} />
      {/* Progress: the month's orbit, then the record. A look at the whole month from the moon in the
          header, not a step deeper into the day, so it comes up over it and closes back to it; its
          orbit opens the reading as a sheet of its own. A modal and not a form sheet, which on
          Android has no bar to carry the title and the Close. */}
      <Stack.Screen name="habits/progress" options={{ ...modalHeaderOptions(theme), title: 'Progress', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      <Stack.Screen name="habits/orbit" options={formSheetOptions(theme)} />
      {/* The new crescent: when and where to look for it. Opened from the day on the evenings it can
          be found, and from Progress on the rest. */}
      <Stack.Screen name="habits/crescent" options={{ ...modalHeaderOptions(theme), title: 'New crescent', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* A single act's or exchange's Stats (figures + graphs) — a pushed transparent screen so
          the fixed sky shows behind its cards. Reached from its options sheet. */}
      <Stack.Screen name="habits/stats" options={transparentScreen} />
      {/* A whole stack's Stats — the same four cards over the stack's seal history, reached
          from "Manage stack". Presented exactly like its per-act sibling above. */}
      <Stack.Screen name="habits/stack-stats" options={transparentScreen} />
      {/* Name a new (empty) stack — the one-field modal behind "Your own stack", the stack
          library's "Your own stack" row and the stack picker's "New stack". */}
      <Stack.Screen name="habits/stack-new" options={modalHeaderOptions(theme)} />
      {/* Rename a stack — the one-field modal behind "Manage stack" → "Edit stack". */}
      <Stack.Screen name="habits/stack-rename" options={modalHeaderOptions(theme)} />
      {/* The stack picker — where an act goes. A native form sheet sized to its content (the
          existing stacks, plus starting a new one). */}
      <Stack.Screen name="habits/add-to-stack" options={formSheetOptions(theme)} />
      {/* One act's options (skip today / stats / edit / move) — raised by an act's `⋯`; a tap on
          the act itself ticks it. */}
      <Stack.Screen name="habits/act-actions" options={formSheetOptions(theme)} />
      {/* "Manage stack" (edit / delete / add acts) for a stack card — raised by its ⋯. */}
      <Stack.Screen name="habits/stack-manage" options={formSheetOptions(theme)} />
      {/* The habit-stacking guide. A pushed screen, not a sheet: it carries a photograph and four
          sections, which a `fitToContents` sheet can neither scroll nor grow to hold. It is opened
          from inside the "New stack" modal, so pushing (a back button, a real title) beats
          stacking a second modal on the first. Its title comes from the guide data. */}
      <Stack.Screen name="habits/stacking-info" />
      {/* Add an exchange: your own, or a ready-made one — presented like "Add a stack" beside it. */}
      <Stack.Screen
        name="habits/exchange-library"
        options={{
          ...modalHeaderOptions(theme),
          title: 'Add an exchange',
          ...closeOptions(close),
        }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* New / edit exchange — a native modal sheet; Cancel/Save live in its nav bar. */}
      <Stack.Screen name="habits/exchange" options={modalHeaderOptions(theme)} />
      {/* The exchange guide — the sibling of `stacking-info`, opened from the "New exchange" form. */}
      <Stack.Screen name="habits/exchange-info" />
      {/* The lunar updates, offered once after the first closed day — the same sheet Settings
          opens from its switch, registered here so the offer lands on Today. */}
      <Stack.Screen name="habits/lunar-updates" options={formSheetOptions(theme)} />
    </SkyStack>
  );
}
