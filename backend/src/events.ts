import { EventEmitter } from 'events';

// Create a global event emitter to broadcast real-time database updates to connected clients
export const globalEvents = new EventEmitter();
