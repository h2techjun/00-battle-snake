// Game Constants
export const CONFIG = {
  // Viewport (what player sees)
  GAME_WIDTH: 900,
  GAME_HEIGHT: 600,

  // Arena (game world size)
  WORLD_WIDTH: 6000,
  WORLD_HEIGHT: 4000,
  ARENA_PADDING: 30,
  GRID_SIZE: 40,

  // Solo mode NPC count
  NPC_COUNT: 12,

  // Snake
  SNAKE_SPEED: 160,           // pixels per second
  SNAKE_SEGMENT_RADIUS: 16,
  SNAKE_SEGMENT_SPACING: 14,  // distance between segment centers
  SNAKE_INITIAL_LENGTH: 18,
  SNAKE_GROWTH_PER_FOOD: 5,

  // Sword
  SWORD_RANGE: 40,            // pixels from head
  SWORD_DURATION: 0.3,        // seconds the slash is active
  SWORD_COOLDOWN: 2.5,        // seconds
  SWORD_WIDTH: 4,

  // Shield
  SHIELD_DURATION: 1.0,       // seconds
  SHIELD_COOLDOWN: 4.0,       // seconds
  SHIELD_RADIUS: 55,          // visual radius around head

  // Food
  FOOD_RADIUS: 14,
  FOOD_SPAWN_INTERVAL: 800,   // ms between auto food spawns
  FOOD_MAX_COUNT: 300,

  // NPC respawn delay (seconds)
  NPC_RESPAWN_DELAY: 3000,
  FOOD_PULSE_SPEED: 2.5,      // pulse animation speed

  // Food type list (cartoon snack items)
  FOOD_TYPES: ['star', 'gem', 'donut', 'candy', 'mushroom', 'heart', 'coin', 'chocolate', 'lollipop', 'cupcake', 'icecream'],

  // Arena Shrink
  SHRINK_START_TIME: 90,      // seconds before shrink begins
  SHRINK_SPEED: 0.5,          // pixels per second per side
  SHRINK_MIN_SIZE: 300,       // minimum arena dimension

  // Visual
  COLORS: {
    PLAYER_1:  { primary: '#00f5ff', glow: '#00aacc', dark: '#004455', name: 'Cyan' },
    PLAYER_2:  { primary: '#ff00cc', glow: '#cc0099', dark: '#440033', name: 'Magenta' },
    PLAYER_3:  { primary: '#00ff88', glow: '#00cc66', dark: '#004422', name: 'Green' },
    PLAYER_4:  { primary: '#ffee00', glow: '#ccbb00', dark: '#443300', name: 'Yellow' },
    PLAYER_5:  { primary: '#ff6600', glow: '#cc4400', dark: '#441100', name: 'Orange' },
    PLAYER_6:  { primary: '#ff2255', glow: '#cc1133', dark: '#440011', name: 'Red' },
    PLAYER_7:  { primary: '#aa44ff', glow: '#7722cc', dark: '#220044', name: 'Purple' },
    PLAYER_8:  { primary: '#00ccff', glow: '#0099cc', dark: '#002244', name: 'Sky' },
    PLAYER_9:  { primary: '#ffaa00', glow: '#cc7700', dark: '#442200', name: 'Amber' },
    PLAYER_10: { primary: '#88ff00', glow: '#55cc00', dark: '#224400', name: 'Lime' },
    NPC:       { primary: '#9999bb', glow: '#666688', dark: '#222233', name: 'Gray' },
    FOOD: { primary: '#ffcc00', glow: '#ff9900' },
    SWORD: { primary: '#ffffff', glow: '#ffff88' },
    SHIELD: { primary: '#4488ff', glow: '#2266dd' },
    ARENA_BG: '#080818',
    ARENA_GRID: 'rgba(100, 100, 255, 0.05)',
    ARENA_BORDER: '#00ffff',
  },

  // Food orb color palette (Slither.io style multicolor)
  FOOD_COLORS: [
    { primary: '#ff4444', glow: '#ff0000' }, // red
    { primary: '#ff8833', glow: '#ff6600' }, // orange
    { primary: '#ffee33', glow: '#ffcc00' }, // yellow
    { primary: '#33ff88', glow: '#00ff66' }, // green
    { primary: '#33ffee', glow: '#00ffcc' }, // teal
    { primary: '#3388ff', glow: '#0066ff' }, // blue
    { primary: '#aa44ff', glow: '#8800ff' }, // purple
    { primary: '#ff44cc', glow: '#ff00aa' }, // pink
    { primary: '#ffffff', glow: '#aaccff' }, // white
    { primary: '#ffaa44', glow: '#ff8800' }, // amber
  ],

  // Boost
  BOOST_SPEED_MULTIPLIER: 2.2,
  BOOST_DRAIN_RATE: 5,        // segments drained per second while boosting
  BOOST_MIN_LENGTH: 6,        // minimum segments needed to boost
  BOOST_TRAIL_INTERVAL: 0.20, // food orb trail every 200ms (드레인과 비슷한 속도)

  // Particles
  PARTICLE_POOL_SIZE: 200,
  KILL_SHAKE_INTENSITY: 8,
  KILL_SHAKE_DURATION: 300,
  DEFLECT_SHAKE_INTENSITY: 4,
  DEFLECT_SHAKE_DURATION: 150,

  // Input
  KEYS_P1: {
    UP: 'W', DOWN: 'S', LEFT: 'A', RIGHT: 'D',
    SWORD: 'J', SHIELD: 'K'
  },

  // Network
  TICK_RATE: 20,              // server updates per second
  MAX_PLAYERS: 10,
  MIN_PLAYERS: 2,

  // AI
  AI_REACTION_DELAY: 0.15,   // seconds between direction changes
  AI_LOOK_AHEAD: 100,        // pixels to scan ahead
  AI_AGGRESSIVENESS: 0.5,    // 0-1 attack vs food priority
};

// Get color by player index (0-based)
export function getPlayerColor(index) {
  const keys = Object.keys(CONFIG.COLORS).filter(k => k.startsWith('PLAYER_'));
  const key = keys[index % keys.length];
  return CONFIG.COLORS[key];
}
