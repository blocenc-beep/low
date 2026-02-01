// Professional 100-Level System with Tiered Progression

export interface LevelTier {
  level: number;
  title: string;
  xpRequired: number;
  badge: string;
  color: string;
  tier: string;
  feeDiscount: number;
  benefits: string[];
}

// Tier definitions for level ranges
const TIER_DEFINITIONS = {
  bronze: { name: "Bronze", color: "orange", badge: "🥉", levels: [1, 10] },
  silver: { name: "Silver", color: "slate", badge: "🥈", levels: [11, 20] },
  gold: { name: "Gold", color: "amber", badge: "🥇", levels: [21, 30] },
  platinum: { name: "Platinum", color: "cyan", badge: "💠", levels: [31, 40] },
  diamond: { name: "Diamond", color: "blue", badge: "💎", levels: [41, 50] },
  master: { name: "Master", color: "purple", badge: "🏆", levels: [51, 60] },
  grandmaster: { name: "Grandmaster", color: "pink", badge: "👑", levels: [61, 70] },
  legend: { name: "Legend", color: "rose", badge: "🌟", levels: [71, 80] },
  mythic: { name: "Mythic", color: "violet", badge: "🔮", levels: [81, 90] },
  immortal: { name: "Immortal", color: "yellow", badge: "⚡", levels: [91, 100] },
};

// Professional titles for each tier
const TIER_TITLES: Record<string, string[]> = {
  bronze: ["Rookie", "Apprentice", "Initiate", "Trainee", "Novice", "Learner", "Student", "Aspirant", "Junior", "Bronze Elite"],
  silver: ["Explorer", "Adventurer", "Pathfinder", "Scout", "Ranger", "Tracker", "Seeker", "Voyager", "Pioneer", "Silver Elite"],
  gold: ["Warrior", "Fighter", "Guardian", "Defender", "Sentinel", "Champion", "Protector", "Knight", "Paladin", "Gold Elite"],
  platinum: ["Specialist", "Expert", "Veteran", "Ace", "Pro", "Strategist", "Tactician", "Commander", "Captain", "Platinum Elite"],
  diamond: ["Master", "Sage", "Oracle", "Virtuoso", "Prodigy", "Genius", "Maestro", "Luminary", "Visionary", "Diamond Elite"],
  master: ["Overlord", "Warlord", "Sovereign", "Monarch", "Emperor", "Dominator", "Conqueror", "Titan", "Colossus", "Master Elite"],
  grandmaster: ["Ascendant", "Celestial", "Ethereal", "Divine", "Seraphim", "Archangel", "Deity", "Supreme", "Apex", "Grandmaster Elite"],
  legend: ["Legend", "Mythmaker", "Storyweaver", "Timekeeper", "Worldshaper", "Realmbender", "Fatewriter", "Dreamwalker", "Voidmaster", "Legend Elite"],
  mythic: ["Mythic", "Primordial", "Cosmic", "Infinite", "Eternal", "Transcendent", "Omniscient", "Absolute", "Ultimate", "Mythic Elite"],
  immortal: ["Immortal", "Godlike", "Paragon", "Nexus Lord", "Dimension King", "Universe Master", "Reality Bender", "Time Lord", "Infinity", "Nexus God"],
};

// Badge progression within tiers (1-10 levels per tier)
const LEVEL_BADGES: Record<string, string[]> = {
  bronze: ["🌱", "🌿", "🍀", "🌾", "🌻", "🌼", "🌸", "🌺", "🏵️", "🥉"],
  silver: ["⚪", "🔘", "⭕", "💿", "🪙", "🌙", "☁️", "❄️", "💨", "🥈"],
  gold: ["✨", "⭐", "🌟", "💫", "🔆", "☀️", "🌞", "💛", "🏅", "🥇"],
  platinum: ["💠", "🔷", "🔹", "🧊", "💎", "🌊", "🐋", "🦋", "👁️", "🔮"],
  diamond: ["💎", "💍", "👑", "🎯", "🎪", "🎭", "🎨", "🖼️", "🏆", "🌈"],
  master: ["🏆", "⚔️", "🗡️", "🛡️", "⚜️", "🔱", "👊", "💪", "🦅", "🐉"],
  grandmaster: ["👑", "🦁", "🐅", "🦊", "🦄", "🐲", "🔥", "⚡", "🌪️", "🌋"],
  legend: ["🌟", "💫", "✨", "🌌", "🪐", "🌍", "🌎", "🌏", "☄️", "🚀"],
  mythic: ["🔮", "🧿", "💜", "🌀", "🎆", "🎇", "🌠", "🌃", "🌉", "🏰"],
  immortal: ["⚡", "💥", "🔆", "🌅", "🌄", "🎑", "🏯", "🗻", "🌋", "👁‍🗨"],
};

// XP calculation: exponential growth
const calculateXP = (level: number): number => {
  if (level === 1) return 0;
  // Base XP grows exponentially
  // Level 2: 50, Level 10: ~500, Level 50: ~50k, Level 100: ~1M
  return Math.floor(25 * Math.pow(level, 2.2));
};

// Fee discount calculation: 0% to 5% (minimal, sustainable)
const calculateFeeDiscount = (level: number): number => {
  return Math.min(5, Math.floor(level * 0.05));
};

// Get tier name for a level
const getTierForLevel = (level: number): string => {
  for (const [tierKey, tierDef] of Object.entries(TIER_DEFINITIONS)) {
    if (level >= tierDef.levels[0] && level <= tierDef.levels[1]) {
      return tierKey;
    }
  }
  return "bronze";
};

// Get level position within tier (0-9)
const getLevelPositionInTier = (level: number): number => {
  const tier = getTierForLevel(level);
  const tierDef = TIER_DEFINITIONS[tier as keyof typeof TIER_DEFINITIONS];
  return (level - tierDef.levels[0]) % 10;
};

// Generate benefits based on level (sustainable - no exchange losses)
const generateBenefits = (level: number): string[] => {
  const benefits: string[] = [];
  
  if (level >= 1) benefits.push("Basic trading access");
  if (level >= 5) benefits.push("Community chat access");
  if (level >= 10) benefits.push("Bronze profile badge");
  if (level >= 15) benefits.push("Market insights access");
  if (level >= 20) benefits.push("Priority queue position");
  if (level >= 25) benefits.push("Advanced charts unlock");
  if (level >= 30) benefits.push("Priority support queue");
  if (level >= 40) benefits.push("Custom price alerts");
  if (level >= 50) benefits.push("VIP badge & border");
  if (level >= 60) benefits.push("Early feature access");
  if (level >= 70) benefits.push("Exclusive events invite");
  if (level >= 80) benefits.push("Leaderboard visibility");
  if (level >= 90) benefits.push("Premium profile themes");
  if (level >= 100) benefits.push("All features unlocked", "Nexus God status");
  
  return benefits.slice(-3); // Return last 3 benefits
};

// Generate all 100 level tiers
export const generateLevelTiers = (): LevelTier[] => {
  const tiers: LevelTier[] = [];
  
  for (let level = 1; level <= 100; level++) {
    const tierKey = getTierForLevel(level);
    const tierDef = TIER_DEFINITIONS[tierKey as keyof typeof TIER_DEFINITIONS];
    const position = getLevelPositionInTier(level);
    
    tiers.push({
      level,
      title: TIER_TITLES[tierKey][position],
      xpRequired: calculateXP(level),
      badge: LEVEL_BADGES[tierKey][position],
      color: tierDef.color,
      tier: tierDef.name,
      feeDiscount: calculateFeeDiscount(level),
      benefits: generateBenefits(level),
    });
  }
  
  return tiers;
};

// Export the generated tiers
export const LEVEL_TIERS: LevelTier[] = generateLevelTiers();

// Get level info from XP
export const getLevelInfo = (xp: number) => {
  let currentTier = LEVEL_TIERS[0];
  let nextTier = LEVEL_TIERS[1];
  
  for (let i = LEVEL_TIERS.length - 1; i >= 0; i--) {
    if (xp >= LEVEL_TIERS[i].xpRequired) {
      currentTier = LEVEL_TIERS[i];
      nextTier = LEVEL_TIERS[Math.min(i + 1, LEVEL_TIERS.length - 1)];
      break;
    }
  }
  
  const xpInCurrentLevel = xp - currentTier.xpRequired;
  const xpForNextLevel = nextTier.xpRequired - currentTier.xpRequired;
  const progress = xpForNextLevel > 0 ? (xpInCurrentLevel / xpForNextLevel) * 100 : 100;
  
  return {
    level: currentTier.level,
    title: currentTier.title,
    badge: currentTier.badge,
    tier: currentTier.tier,
    color: currentTier.color,
    feeDiscount: currentTier.feeDiscount,
    benefits: currentTier.benefits,
    nextTitle: nextTier.title,
    nextLevel: nextTier.level,
    xp,
    xpForNext: nextTier.xpRequired,
    progress: Math.min(progress, 100),
  };
};

// Get tier color classes
export const getTierColorClasses = (tier: string) => {
  const colors: Record<string, { bg: string; text: string; border: string; gradient: string }> = {
    Bronze: { 
      bg: "bg-orange-500/10", 
      text: "text-orange-500", 
      border: "border-orange-500/30",
      gradient: "from-orange-500/20 to-orange-600/10"
    },
    Silver: { 
      bg: "bg-slate-400/10", 
      text: "text-slate-400", 
      border: "border-slate-400/30",
      gradient: "from-slate-400/20 to-slate-500/10"
    },
    Gold: { 
      bg: "bg-amber-500/10", 
      text: "text-amber-500", 
      border: "border-amber-500/30",
      gradient: "from-amber-500/20 to-amber-600/10"
    },
    Platinum: { 
      bg: "bg-cyan-500/10", 
      text: "text-cyan-500", 
      border: "border-cyan-500/30",
      gradient: "from-cyan-500/20 to-cyan-600/10"
    },
    Diamond: { 
      bg: "bg-blue-500/10", 
      text: "text-blue-500", 
      border: "border-blue-500/30",
      gradient: "from-blue-500/20 to-blue-600/10"
    },
    Master: { 
      bg: "bg-purple-500/10", 
      text: "text-purple-500", 
      border: "border-purple-500/30",
      gradient: "from-purple-500/20 to-purple-600/10"
    },
    Grandmaster: { 
      bg: "bg-pink-500/10", 
      text: "text-pink-500", 
      border: "border-pink-500/30",
      gradient: "from-pink-500/20 to-pink-600/10"
    },
    Legend: { 
      bg: "bg-rose-500/10", 
      text: "text-rose-500", 
      border: "border-rose-500/30",
      gradient: "from-rose-500/20 to-rose-600/10"
    },
    Mythic: { 
      bg: "bg-violet-500/10", 
      text: "text-violet-500", 
      border: "border-violet-500/30",
      gradient: "from-violet-500/20 to-violet-600/10"
    },
    Immortal: { 
      bg: "bg-yellow-500/10", 
      text: "text-yellow-500", 
      border: "border-yellow-500/30",
      gradient: "from-yellow-500/20 to-yellow-600/10"
    },
  };
  return colors[tier] || colors.Bronze;
};

// Format XP for display
export const formatXP = (xp: number): string => {
  if (xp >= 1000000) return `${(xp / 1000000).toFixed(1)}M`;
  if (xp >= 1000) return `${(xp / 1000).toFixed(1)}K`;
  return xp.toString();
};
