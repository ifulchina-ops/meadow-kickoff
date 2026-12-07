// Meadow Kickoff — the two original teams: their names, kits, and the 5-a-side formation
// anchors each player's AI returns to. Anchors are written for a team defending the left
// goal and attacking right; the match mirrors them for the other side and the second half.

export const ROLE_KEEPER = 'keeper';
export const ROLE_DEFENDER = 'defender';
export const ROLE_MIDFIELDER = 'midfielder';
export const ROLE_FORWARD = 'forward';

/**
 * One formation slot: a role, a shirt number, and the anchor the player holds when the ball
 * is at the centre spot. x is metres from the centre toward the attacked goal.
 */
function slot(role, number, anchorX, anchorY, pace, finishing) {
  return { role, number, anchorX, anchorY, pace, finishing };
}

export const TEAMS = [
  {
    id: 'foxes',
    name: 'Harbor Foxes',
    short: 'FOX',
    kit: { shirt: '#f2762e', shirtTrim: '#ffffff', shorts: '#23272e', socks: '#f2762e', keeper: '#ffd23f' },
    players: [
      { name: 'Galih', ...slot(ROLE_KEEPER, 1, -31.5, 0, 0.92, 0.2) },
      { name: 'Bimo', ...slot(ROLE_DEFENDER, 4, -20, -7.5, 0.98, 0.35) },
      { name: 'Sari', ...slot(ROLE_DEFENDER, 5, -20, 7.5, 1.0, 0.4) },
      { name: 'Dimas', ...slot(ROLE_MIDFIELDER, 8, -8, 0, 1.04, 0.62) },
      { name: 'Raka', ...slot(ROLE_FORWARD, 9, 6, -2, 1.08, 0.88) },
    ],
  },
  {
    id: 'owls',
    name: 'Summit Owls',
    short: 'OWL',
    kit: { shirt: '#1597a5', shirtTrim: '#0b3b4d', shorts: '#f4f6f8', socks: '#1597a5', keeper: '#8e5bd6' },
    players: [
      { name: 'Wulan', ...slot(ROLE_KEEPER, 1, -31.5, 0, 0.94, 0.2) },
      { name: 'Fajar', ...slot(ROLE_DEFENDER, 3, -20, -7.5, 1.0, 0.38) },
      { name: 'Tania', ...slot(ROLE_DEFENDER, 6, -20, 7.5, 1.02, 0.42) },
      { name: 'Yoga', ...slot(ROLE_MIDFIELDER, 7, -8, 0, 1.03, 0.6) },
      { name: 'Nara', ...slot(ROLE_FORWARD, 10, 6, 2, 1.07, 0.86) },
    ],
  },
];

/** The kit colour a player wears: keepers stand out from both outfield kits. */
export function shirtColour(team, player) {
  return player.role === ROLE_KEEPER ? team.kit.keeper : team.kit.shirt;
}
