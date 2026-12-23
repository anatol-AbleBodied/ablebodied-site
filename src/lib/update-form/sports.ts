/** The sports the wiki sorts organizations by, with its ids and names. */
export interface Sport {
  id: string;
  name: string;
  about: string;
  /** What an organization may have for it, as an example. */
  equipment?: string;
}
export const SPORTS: Sport[] = [
  { id: 'cycling', name: 'Cycling', about: 'Handcycles, trikes, mountain biking' },
  { id: 'paddling', name: 'Paddling', about: 'Kayaking, canoeing, rafting, rowing', equipment: 'Tandem kayaks, outriggers, adapted seats' },
  { id: 'snow', name: 'Skiing and snowboarding', about: 'Sit-skis, cross-country, snowshoes', equipment: 'Bi-skis, mono-skis, outriggers' },
  { id: 'trails', name: 'Hiking and camping', about: 'Trails, track chairs, campsites', equipment: 'Track chairs, trail wheelchairs' },
  { id: 'court', name: 'Team and court sports', about: 'Basketball, tennis, rugby, boccia', equipment: 'Sports wheelchairs, ramps' },
  { id: 'climbing', name: 'Climbing', about: 'Rock, ice and indoor walls', equipment: 'Seated harnesses, pulley systems' },
  { id: 'fitness', name: 'Fitness, yoga and dance', about: 'Yoga, weights, martial arts', equipment: 'Arm bikes, wheelchair-friendly machines' },
  { id: 'shooting', name: 'Archery and shooting', about: 'Archery and target shooting', equipment: 'Bow stands, trigger adaptations' },
  { id: 'surf', name: 'Surfing and water skiing', about: 'Surfing, water skiing, wakeboarding', equipment: 'Sit-skis, adapted boards' },
  { id: 'swimming', name: 'Swimming and diving', about: 'Pools, water aerobics, scuba', equipment: 'Pool lifts, water wheelchairs' },
  { id: 'ice', name: 'Ice sports', about: 'Sled hockey, skating, curling', equipment: 'Hockey sleds, curling sticks' },
  { id: 'running', name: 'Track and racing', about: 'Racing wheelchairs, running, triathlon', equipment: 'Racing wheelchairs' },
  { id: 'golf', name: 'Golf', about: 'Adaptive golf', equipment: 'Standing golf carts' },
  { id: 'fishing', name: 'Fishing and hunting', about: 'Piers, boats, adapted gear', equipment: 'Rod holders, electric reels' },
  { id: 'sailing', name: 'Sailing and boating', about: 'Sailing, boat trips, windsurfing', equipment: 'Boats with a lift or adapted seats' },
  { id: 'horses', name: 'Horse riding', about: 'Riding and carriage driving', equipment: 'Mounting lift, adapted saddles' },
  { id: 'beach', name: 'Beach access', about: 'Beach wheelchairs to borrow or rent', equipment: 'Beach wheelchairs, mats' },
];
/** Those with a short section of their own. Cycling has a longer one. */
export const OTHERS = SPORTS.filter(({ id }) => id !== 'cycling');
