import { Stack, useRouter } from 'expo-router';

import { closeOptions, closeToolbar } from '@/components/form-header-actions';
import { TabStack } from '@/components/tab-stack';
import { useTheme } from '@/hooks/use-theme';
import { formSheetOptions, modalHeaderOptions, transparentScreen } from '@/lib/header-options';

// A screen opened straight from a link (a sheet or a pushed record) still gets the tab's root
// under it, so its back/close always has somewhere to land.
export const unstable_settings = { anchor: 'index' };

/**
 * The Habits tab's native Stack, laid over the shared fixed sky (see {@link TabStack}).
 * `HabitsProvider` lives at the (tabs) root (so the tab bar's badge shares this state); the
 * editor modal and sheet routes here are its descendants, so they keep the same habit state
 * and the list survives a round-trip to the sheet.
 *
 * `headerLargeTitleEnabled` is set per-screen (on `index`, in its body), not here — leaving it in
 * `screenOptions` would give the pushed modal a phantom large-title block.
 */
export default function HabitsStackLayout() {
  const theme = useTheme();
  const router = useRouter();
  const close = () => router.back();
  return (
    <TabStack>
      {/* Transparent so the fixed sky behind the stack shows through the (transparent) list. */}
      <Stack.Screen name="index" options={transparentScreen} />
      {/* The "+" fork: four things you can start, repeating or one-off — a compact form sheet whose
          rows name the noun each one makes. */}
      <Stack.Screen name="add-menu" options={formSheetOptions(theme)} />
      {/* Add a stack: your own, or a ready-made one anchored to a moment the day already has — a
          native modal sheet with a left-aligned Close, like Discover ("Add a habit") beside it. */}
      <Stack.Screen
        name="stack-library"
        options={{ ...modalHeaderOptions(theme), title: 'Add a stack', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* Add an act: search/filter the curated Sunnah library or create your own — a native
          modal sheet, with a native search bar and a left-aligned Close; the chips lead the list.
          The screen titles itself ("Add a habit", or "Add an act" with a `stackId`); this is
          the same words as the fallback, so the bar never flashes the route's name first. */}
      <Stack.Screen
        name="discover"
        options={{ ...modalHeaderOptions(theme), title: 'Add a habit', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* New / edit habit — a native modal sheet; Cancel/Save live in its nav bar. */}
      <Stack.Screen name="editor" options={modalHeaderOptions(theme)} />
      {/* Progress: the month's orbit, then the record. A look at the whole month from the moon in the
          header, not a step deeper into the day, so it comes up over it and closes back to it; its
          orbit opens the reading as a sheet of its own. A modal and not a form sheet, which on
          Android has no bar to carry the title and the Close. */}
      <Stack.Screen name="progress" options={{ ...modalHeaderOptions(theme), title: 'Progress', ...closeOptions(close) }}>
        {closeToolbar(close)}
      </Stack.Screen>
      <Stack.Screen name="orbit" options={formSheetOptions(theme)} />
      {/* A single act's or exchange's Stats (figures + graphs) — a pushed transparent screen so
          the fixed sky shows behind its cards. Reached from its options sheet. */}
      <Stack.Screen name="stats" options={transparentScreen} />
      {/* A whole stack's Stats — the same four cards over the stack's seal history, reached
          from "Manage stack". Presented exactly like its per-act sibling above. */}
      <Stack.Screen name="stack-stats" options={transparentScreen} />
      {/* Name a new (empty) stack — the one-field modal behind "Your own stack", the stack
          library's "Your own stack" row and the stack picker's "New stack". */}
      <Stack.Screen name="stack-new" options={modalHeaderOptions(theme)} />
      {/* Rename a stack — the one-field modal behind "Manage stack" → "Edit stack". */}
      <Stack.Screen name="stack-rename" options={modalHeaderOptions(theme)} />
      {/* The stack picker — where an act goes. A native form sheet sized to its content (the
          existing stacks, plus starting a new one). */}
      <Stack.Screen name="add-to-stack" options={formSheetOptions(theme)} />
      {/* One act's options (skip today / stats / edit / move) — raised by an act's `⋯`; a tap on
          the act itself ticks it. */}
      <Stack.Screen name="act-actions" options={formSheetOptions(theme)} />
      {/* "Manage stack" (edit / delete / add acts) for a stack card — raised by its ⋯. */}
      <Stack.Screen name="stack-manage" options={formSheetOptions(theme)} />
      {/* The habit-stacking guide. A pushed screen, not a sheet: it carries a photograph and four
          sections, which a `fitToContents` sheet can neither scroll nor grow to hold. It is opened
          from inside the "New stack" modal, so pushing (a back button, a real title) beats
          stacking a second modal on the first. Its title comes from the guide data. */}
      <Stack.Screen name="stacking-info" />
      {/* Add an exchange: your own, or a ready-made one — presented like "Add a stack" beside it. */}
      <Stack.Screen
        name="exchange-library"
        options={{
          ...modalHeaderOptions(theme),
          title: 'Add an exchange',
          ...closeOptions(close),
        }}>
        {closeToolbar(close)}
      </Stack.Screen>
      {/* New / edit exchange — a native modal sheet; Cancel/Save live in its nav bar. */}
      <Stack.Screen name="exchange" options={modalHeaderOptions(theme)} />
      {/* The exchange guide — the sibling of `stacking-info`, opened from the "New exchange" form. */}
      <Stack.Screen name="exchange-info" />
      {/* The lunar updates, offered once after the first closed day — the same sheet Settings
          opens from its switch, registered here so the offer lands on Today. */}
      <Stack.Screen name="lunar-updates" options={formSheetOptions(theme)} />
    </TabStack>
  );
}
