import { ScopedKey } from 'hooks/useLocalStorage';
import { useDrawerToggle } from 'hooks/useDrawerToggle';
import type { MenuContextValue } from './MenuProvider.types';

export function useMenuViewModel(): MenuContextValue {
    return useDrawerToggle(ScopedKey.drawer.main.toggle);
}
