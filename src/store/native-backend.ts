import { Native } from './native';
import type { Backend } from './store';

export const nativeBackend: Backend = {
  load: async () => (await Native.load()).records,
  apply: (puts, deletes) => Native.apply({ puts, deletes }),
};
