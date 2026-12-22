import type { User } from './types';

export type Profile = Pick<User, 'name' | 'email' | 'handle' | 'avatar'>;
