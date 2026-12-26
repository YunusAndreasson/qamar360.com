/**
 * A setting picked from the phone's own menu: SwiftUI's on iOS, which owns the press and reports an
 * id; Material's on Android, which the row opens and closes itself.
 */
import { beforeEach, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createElement, type ReactNode } from 'react';

import { SettingsMenuRow } from '@/components/settings-menu-row';
import { SettingsMenuRow as AndroidMenuRow } from '@/components/settings-menu-row.android';

type MenuProps = {
  actions: { id: string; title: string; state: string }[];
  onPressAction: (event: { nativeEvent: { event: string } }) => void;
  children: ReactNode;
};
type ItemProps = { selected: boolean; onClick: () => void };

const mockSelection = jest.fn();
const mockMenu = jest.fn((_props: MenuProps) => {});
const mockPopup = jest.fn((_props: { expanded: boolean }) => {});
const mockItem = jest.fn((_props: ItemProps) => {});

jest.mock('@expo/ui/community/menu', () => ({
  MenuView: (props: MenuProps) => {
    mockMenu(props);
    return props.children;
  },
}));
jest.mock('@expo/ui/jetpack-compose', () => {
  const pass = ({ children }: { children?: ReactNode }) => children ?? null;
  return {
    Host: pass,
    Box: pass,
    Text: () => null,
    DropdownMenuGroup: pass,
    DropdownMenuPopup: (props: { expanded: boolean; children: ReactNode }) => {
      mockPopup(props);
      return props.children;
    },
    SelectableDropdownMenuItem: Object.assign(
      (props: ItemProps) => {
        mockItem(props);
        return null;
      },
      { Text: pass, SelectedLeadingIcon: pass },
    ),
  };
});
jest.mock('@/constants/motion', () => ({ ListPressDelay: 0 }));
jest.mock('@/lib/haptics', () => ({ haptics: { selection: () => mockSelection() } }));
jest.mock('@/lib/preferences', () => ({ usePreference: () => 'system' }));
jest.mock('@/components/app-icon', () => ({ AppIcon: () => null }));
jest.mock('@/components/app-switch', () => ({ AppSwitch: () => null }));

const onChange = jest.fn();
const props = {
  icon: 'appearanceAuto',
  label: 'Appearance',
  options: [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ],
  value: 'light',
  onChange,
} as const;

beforeEach(() => {
  jest.clearAllMocks();
});

it('iOS: marks the value it has, and changes only on another one', async () => {
  await render(createElement(SettingsMenuRow, props));
  // The menu takes the press, so the row inside has to say that it is a button, and what it holds.
  expect(screen.getByRole('button', { name: 'Appearance, Light' })).toBeTruthy();

  const menu = mockMenu.mock.lastCall![0];
  expect(menu.actions.map(({ title, state }) => `${title} ${state}`)).toEqual(['System off', 'Light on', 'Dark off']);

  await act(async () => menu.onPressAction({ nativeEvent: { event: 'light' } }));
  expect(onChange).not.toHaveBeenCalled();
  expect(mockSelection).not.toHaveBeenCalled();

  await act(async () => menu.onPressAction({ nativeEvent: { event: 'dark' } }));
  expect(onChange).toHaveBeenCalledWith('dark');
  expect(mockSelection).toHaveBeenCalledTimes(1);
});

it('Android: opens from the row, closes on the choice, and changes only on another one', async () => {
  const expanded = () => mockPopup.mock.lastCall![0].expanded;
  const items = () => mockItem.mock.calls.slice(-3).map(([item]) => item);

  await render(createElement(AndroidMenuRow, props));
  expect(expanded()).toBe(false);

  await fireEvent.press(screen.getByRole('button', { name: 'Appearance, Light' }));
  expect(expanded()).toBe(true);
  expect(items().map((item) => item.selected)).toEqual([false, true, false]);

  await act(async () => items()[1]!.onClick());
  expect(expanded()).toBe(false);
  expect(onChange).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Appearance, Light' }));
  await act(async () => items()[2]!.onClick());
  expect(expanded()).toBe(false);
  expect(onChange).toHaveBeenCalledWith('dark');
  expect(mockSelection).toHaveBeenCalledTimes(1);
});
