/** An add that could not be saved keeps what was typed, or takes back what it half did. */
import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement } from 'react';

import HabitEditorScreen from '@/app/(app)/habits/editor';
import StackLibraryScreen from '@/app/(app)/habits/stack-library';
import { TaskSection } from '@/components/task-section';
import { CURATED_STACKS } from '@/constants/curated-stacks';

const mockBack = jest.fn();
let mockFocused = true;
const mockToast = jest.fn();
let mockHeader: { onSave: () => void; onCancel: () => void; canSave: boolean };
const mockHabits = {
  habits: [] as { id: string; name: string; stack_id: string | null; position: number }[],
  stacks: [] as { id: string; name: string }[],
  error: null,
  dismissError: jest.fn(),
  createHabits: jest.fn<(inputs: { name: string }[]) => Promise<{ id: string }[]>>(),
  updateStack: jest.fn<() => Promise<boolean>>(),
  createStack: jest.fn(),
  deleteHabit: jest.fn(),
};

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useRouter: () => ({ back: mockBack, navigate: () => {} }),
  useNavigation: () => ({ isFocused: () => mockFocused }),
  useLocalSearchParams: () => ({ id: 'new' }),
  useFocusEffect: () => {},
}));
jest.mock('@/components/form-header-actions', () => ({
  FormHeaderActions: (props: typeof mockHeader) => { mockHeader = props; return null; },
}));
jest.mock('@/components/form-screen', () => ({ FormScreen: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/app-screen', () => ({ AppScreen: ({ children }: { children: unknown }) => children }));
jest.mock('@/components/guide-intro', () => ({ GuideIntro: () => null }));
jest.mock('@/components/toast', () => ({ useToast: () => ({ show: mockToast }) }));
jest.mock('@/hooks/use-back-if-stale', () => ({ useBackIfStale: () => {} }));
jest.mock('@/hooks/use-stack-actions', () => ({ useStackActions: () => () => {} }));
jest.mock('@/hooks/use-habits', () => ({ useHabits: () => mockHabits }));
jest.mock('@/hooks/use-catalog', () => {
  const { CURATED_STACKS: stacks } = jest.requireActual<{ CURATED_STACKS: { acts: { presetId: string }[] }[] }>('@/constants/curated-stacks');
  const ids = [...new Set(stacks.flatMap((stack) => stack.acts.map((act) => act.presetId)))];
  return { useCatalog: () => ({ presets: ids.map((id) => ({ id, name: id })) }) };
});
jest.mock('@/lib/haptics', () => ({ haptics: { added: jest.fn(), selection: jest.fn() } }));
jest.mock('@/lib/analytics', () => ({ analytics: { track: async () => {} } }));
jest.mock('@/lib/preferences', () => ({ usePreference: () => 'system' }));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => false }));
jest.mock('react-native-gesture-handler', () => ({
  Touchable: jest.requireActual<{ Pressable: unknown }>('react-native').Pressable,
}));
jest.mock('@/constants/motion', () => ({ ListPressDelay: 0 }));
jest.mock('@/components/selectable-pill', () => ({ SelectablePill: () => null }));
jest.mock('@/components/segmented', () => ({ Segmented: () => null }));
jest.mock('@/components/weekday-picker', () => ({ WeekdayPicker: () => null }));
jest.mock('@/components/ornament/geometric-backdrop', () => ({ GeometricBackdrop: () => null }));
jest.mock('@/components/task-row', () => ({ TaskRow: () => null }));
jest.mock('@/components/fold', () => ({ Fold: () => null }));
jest.mock('@/components/pressable-scale', () => ({
  PressableScale: jest.requireActual<{ Pressable: unknown }>('react-native').Pressable,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockFocused = true;
  mockHabits.habits = [];
  mockHabits.stacks = [];
});

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => { resolve = yes; });
  return { promise, resolve };
};

it('the editor stays open and filled in until the habit is saved', async () => {
  const first = deferred<{ id: string }[]>();
  mockHabits.createHabits.mockReturnValueOnce(first.promise).mockResolvedValueOnce([{ id: 'saved' }]);
  await render(createElement(HabitEditorScreen));
  await fireEvent.changeText(screen.getByPlaceholderText(/Read 1 page/), 'Read');
  await act(async () => { mockHeader.onSave(); });
  expect(mockHeader.canSave).toBe(false);
  await act(async () => { mockHeader.onSave(); });
  expect(mockHabits.createHabits).toHaveBeenCalledTimes(1);
  expect(mockBack).not.toHaveBeenCalled();
  await act(async () => { first.resolve([]); });
  expect(mockBack).not.toHaveBeenCalled();
  expect(screen.getByPlaceholderText(/Read 1 page/).props.value).toBe('Read');
  await act(async () => { mockHeader.onSave(); });
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('an editor left while saving does not go back a second time', async () => {
  const save = deferred<{ id: string }[]>();
  mockHabits.createHabits.mockReturnValueOnce(save.promise);
  await render(createElement(HabitEditorScreen));
  await fireEvent.changeText(screen.getByPlaceholderText(/Read 1 page/), 'Read');
  await act(async () => { mockHeader.onSave(); });
  await act(async () => { mockHeader.onCancel(); });
  mockFocused = false;
  await act(async () => { save.resolve([{ id: 'saved' }]); });
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it('a to-do that was not saved goes back in the field', async () => {
  const onCreate = jest.fn<(title: string) => Promise<boolean>>().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const nothing = () => {};
  await render(createElement(TaskSection, {
    composerOpenRef: { current: null }, tasks: [], loading: false, today: '2026-10-18', viewDate: '2026-10-18',
    isToday: true, composeRequested: true, onComposeHandled: nothing, onCreate, onToggle: nothing, onRename: nothing, onDelete: nothing,
  }));
  const field = () => screen.getByLabelText('To-do');
  await fireEvent.changeText(field(), 'Call home');
  await fireEvent(field(), 'submitEditing');
  expect(field().props.value).toBe('Call home');
  await fireEvent(field(), 'submitEditing');
  expect(field().props.value).toBe('');
});

it('a ready-made stack whose acts could not join the stack is taken back, not reported as added', async () => {
  const curated = CURATED_STACKS[0]!;
  mockHabits.stacks = [{ id: 'mine', name: curated.name }];
  mockHabits.createHabits.mockImplementation(async (inputs) => inputs.map((_, i) => ({ id: `new-${i}` })));
  mockHabits.updateStack.mockResolvedValue(false);
  await render(createElement(StackLibraryScreen));
  await fireEvent.press(screen.getByLabelText(`Add the ${curated.name} stack`));
  await act(async () => {});
  expect(mockHabits.updateStack).toHaveBeenCalledTimes(1);
  expect(mockToast).not.toHaveBeenCalled();
  expect(mockHabits.deleteHabit).toHaveBeenCalledTimes(curated.acts.length);
});
