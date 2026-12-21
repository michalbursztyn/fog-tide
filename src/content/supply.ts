// Pierwszy łańcuch strategiczny: źródło lub klan → fizyczna dostawa → rdzeń machiny.
export const AMBER = {
  capacity: 6, batch: 2, extractionTime: 75, sourceCooldown: 180, merchantCooldown: 300,
  extractionCost: { food: 30, mat: 25 }, merchantCost: { food: 100, mat: 40 },
  coreCost: { mat: 60, ess: 25 }, coreAmber: 2, coreLimit: 3,
  workshopReach: 3.5, siegeMult: 1.3, transportTimeout: 600,
} as const;
