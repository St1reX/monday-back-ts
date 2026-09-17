import type { AppUser } from '../types/appUser.types.js';
import type { SocketActor } from '../types/socket.types.js';

export function toSocketActor(user: Pick<AppUser, 'id' | 'username'>): SocketActor;
export function toSocketActor(user: null | undefined): null;
export function toSocketActor(user: Pick<AppUser, 'id' | 'username'> | null | undefined): SocketActor | null;
export function toSocketActor(user: Pick<AppUser, 'id' | 'username'> | null | undefined): SocketActor | null {
    if (!user) return null;

    return {
        id: user.id,
        username: user.username,
    };
}
