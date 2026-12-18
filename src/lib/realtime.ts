/**
 * supabase-js returns the SAME channel object for a repeated topic name, and `.on()` throws once that channel
 * is subscribed. Several components can mount the same hook (e.g. inbox list + tab badge), so every
 * subscription gets its own topic.
 */
let seq = 0;
export const uniqueTopic = (name: string) => `${name}:${++seq}`;
