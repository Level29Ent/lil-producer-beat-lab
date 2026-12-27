import type { Genre } from './sequencer.ts';
import type { Avatar, CharacterId } from './studioRoom.ts';

export interface Character {
  id: CharacterId; name: string; role: string; bio: string; quote: string; cheer: string;
  vibe: string; genre: Genre; dance: string; danceName: string;
  color: string; secondary: string; headphones: string; hairColor: string; avatar: Avatar;
}
export const CHARACTER_IDS: CharacterId[] = ['lil', 'melody', 'jingles', 'synth', 'crunch'];
export const CHARACTERS: Record<CharacterId, Character> = {
  lil: {
    id: 'lil', name: "Lil' Jester", role: 'Studio Leader',
    bio: 'A confident, smooth studio leader who makes deep 808 grooves bounce.',
    quote: "Let's make it bounce, one beat at a time!", cheer: 'Smooth moves! That beat is all yours!',
    vibe: 'Houston Bounce / 808 Groove', genre: 'trap', dance: 'bounce', danceName: 'Houston Bounce',
    color: '#e45d45', secondary: '#f2c75c', headphones: '#3d9b91', hairColor: '#211510',
    avatar: { skin: 'brown', hair: 'twists' },
  },
  melody: {
    id: 'melody', name: 'Melody Bells', role: 'Singer & Producer',
    bio: 'A creative, soulful singer who turns warm piano chords into beautiful songs.',
    quote: 'Every little note has a song inside!', cheer: 'Beautiful! Your melody is singing!',
    vibe: 'R&B / Melodic Keys', genre: 'rnb', dance: 'sway', danceName: 'Soulful Sway',
    color: '#a970ff', secondary: '#ff9ed8', headphones: '#ffd6f5', hairColor: '#241713',
    avatar: { skin: 'deep', hair: 'puffs' },
  },
  jingles: {
    id: 'jingles', name: 'DJ Jingles', role: 'Party Hype DJ',
    bio: 'A high-energy DJ who gets the whole block party dancing together.',
    quote: 'Jingle, jingle! Everybody jump!', cheer: '¡Bravo! The whole party loves it!',
    vibe: 'Block Party / Percussion Bounce', genre: 'afro', dance: 'jump', danceName: 'Party Jump',
    color: '#ff8a32', secondary: '#ffe14d', headphones: '#ff4d5e', hairColor: '#2b1b14',
    avatar: { skin: 'tan', hair: 'spiky' },
  },
  synth: {
    id: 'synth', name: 'Synth Spark', role: 'Synth & Melody Whiz',
    bio: 'A clever inventor who builds sparkling melodies with colorful synthesizers.',
    quote: 'Press a button, discover a new sound!', cheer: 'Sparkling science! You solved it!',
    vibe: 'Neon Pop / Future Synth', genre: 'pop', dance: 'robot', danceName: 'Neon Robot',
    color: '#22d3ee', secondary: '#7c6cff', headphones: '#c4ff4d', hairColor: '#171827',
    avatar: { skin: 'golden', hair: 'bangs' },
  },
  crunch: {
    id: 'crunch', name: 'MC Crunch', role: 'Live-Drum Groove Maker',
    bio: 'A funny, energetic drummer who can find a rhythm on just about anything.',
    quote: 'Boom, bap, wiggle! Did my hat just drum?', cheer: 'Boom-bap-a-roo! Super drumming!',
    vibe: 'Boom-Bap / Funk Drums', genre: 'hiphop', dance: 'wiggle', danceName: 'Funky Wiggle',
    color: '#65d96b', secondary: '#ffcf40', headphones: '#ff7043', hairColor: '#b56532',
    avatar: { skin: 'light', hair: 'bob' },
  },
};
export function rivalFor(id: CharacterId): CharacterId { return id === 'jingles' ? 'lil' : 'jingles'; }
