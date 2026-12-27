/** The sports the wiki sorts organizations by, with its ids and names. */
export interface Sport {
  id: string;
  name: string;
  about: string;
}
export const SPORTS: Sport[] = [
  { id: 'cycling', name: 'Cycling', about: 'Handcycles, trikes, mountain biking' },
  { id: 'paddling', name: 'Paddling', about: 'Kayaking, canoeing, rafting, rowing' },
  { id: 'snow', name: 'Skiing and snowboarding', about: 'Sit-skis, cross-country, snowshoes' },
  { id: 'trails', name: 'Hiking and camping', about: 'Trails, track chairs, campsites' },
  { id: 'court', name: 'Team and court sports', about: 'Basketball, tennis, rugby, boccia' },
  { id: 'climbing', name: 'Climbing', about: 'Rock, ice and indoor walls' },
  { id: 'fitness', name: 'Fitness, yoga and dance', about: 'Yoga, weights, martial arts' },
  { id: 'shooting', name: 'Archery and shooting', about: 'Archery and target shooting' },
  { id: 'surf', name: 'Surfing and water skiing', about: 'Surfing, water skiing, wakeboarding' },
  { id: 'swimming', name: 'Swimming and diving', about: 'Pools, water aerobics, scuba' },
  { id: 'ice', name: 'Ice sports', about: 'Sled hockey, skating, curling' },
  { id: 'running', name: 'Track and racing', about: 'Racing wheelchairs, running, triathlon' },
  { id: 'golf', name: 'Golf', about: 'Adaptive golf' },
  { id: 'fishing', name: 'Fishing and hunting', about: 'Piers, boats, adapted gear' },
  { id: 'sailing', name: 'Sailing and boating', about: 'Sailing, boat trips, windsurfing' },
  { id: 'horses', name: 'Horse riding', about: 'Riding and carriage driving' },
  { id: 'beach', name: 'Beach access', about: 'Beach wheelchairs to borrow or rent' },
];
/** Those with a short section of their own. Cycling has a longer one. */
export const OTHERS = SPORTS.filter(({ id }) => id !== 'cycling');
