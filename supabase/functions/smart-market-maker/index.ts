import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Virtual bot IDs for market making (10 distinct bots)
const VIRTUAL_BOT_IDS = [
  '00000000-0001-0000-0000-000000000001',
  '00000000-0001-0000-0000-000000000002',
  '00000000-0001-0000-0000-000000000003',
  '00000000-0001-0000-0000-000000000004',
  '00000000-0001-0000-0000-000000000005',
  '00000000-0001-0000-0000-000000000006',
  '00000000-0001-0000-0000-000000000007',
  '00000000-0001-0000-0000-000000000008',
  '00000000-0001-0000-0000-000000000009',
  '00000000-0001-0000-0000-000000000010',
];

// ============== TIGHT SPREAD CONFIGURATION ==============
const SPREAD_CONFIG = {
  MAX_SPREAD_PERCENT: 0.0005,
  TICK_SIZE: 0.01,
  LEVELS_PER_SIDE: 30,
  LEVEL_INCREMENT_PERCENT: 0.00015,
  BASE_ORDER_USD: 50,
  WHALE_MULTIPLIER: 10,
};

// ============== 45 TA PATTERNS ==============
type TAPattern = 
  // Classic Patterns (15)
  | 'ascending_triangle'
  | 'descending_triangle'
  | 'symmetrical_triangle'
  | 'double_bottom'
  | 'double_top'
  | 'triple_bottom'
  | 'triple_top'
  | 'head_and_shoulders'
  | 'inverse_head_and_shoulders'
  | 'rising_wedge'
  | 'falling_wedge'
  | 'bull_flag'
  | 'bear_flag'
  | 'bull_pennant'
  | 'bear_pennant'
  // Continuation Patterns (8)
  | 'ascending_channel'
  | 'descending_channel'
  | 'horizontal_channel'
  | 'cup_and_handle'
  | 'inverse_cup_and_handle'
  | 'rectangle_bullish'
  | 'rectangle_bearish'
  | 'rounding_bottom'
  // Harmonic Patterns (8)
  | 'gartley_bullish'
  | 'gartley_bearish'
  | 'butterfly_bullish'
  | 'butterfly_bearish'
  | 'bat_bullish'
  | 'bat_bearish'
  | 'crab_bullish'
  | 'crab_bearish'
  // Reversal & Momentum (8)
  | 'support_bounce'
  | 'resistance_rejection'
  | 'breakout_up'
  | 'breakout_down'
  | 'fakeout_up'
  | 'fakeout_down'
  | 'v_bottom'
  | 'v_top'
  // Consolidation & Range (6)
  | 'consolidation'
  | 'accumulation'
  | 'distribution'
  | 'range_expansion'
  | 'squeeze_breakout'
  | 'volatility_contraction';

interface PatternState {
  currentPattern: TAPattern;
  patternProgress: number;
  patternDuration: number;
  patternStartPrice: number;
  patternTargetPrice: number;
  patternPhase: 'setup' | 'trigger' | 'execution' | 'completion';
  priceHistory: number[];
}

class TAPatternEngine {
  static patterns: TAPattern[] = [
    // Classic Patterns
    'ascending_triangle', 'descending_triangle', 'symmetrical_triangle',
    'double_bottom', 'double_top', 'triple_bottom', 'triple_top',
    'head_and_shoulders', 'inverse_head_and_shoulders',
    'rising_wedge', 'falling_wedge', 'bull_flag', 'bear_flag',
    'bull_pennant', 'bear_pennant',
    // Continuation
    'ascending_channel', 'descending_channel', 'horizontal_channel',
    'cup_and_handle', 'inverse_cup_and_handle',
    'rectangle_bullish', 'rectangle_bearish', 'rounding_bottom',
    // Harmonic
    'gartley_bullish', 'gartley_bearish', 'butterfly_bullish', 'butterfly_bearish',
    'bat_bullish', 'bat_bearish', 'crab_bullish', 'crab_bearish',
    // Reversal & Momentum
    'support_bounce', 'resistance_rejection', 'breakout_up', 'breakout_down',
    'fakeout_up', 'fakeout_down', 'v_bottom', 'v_top',
    // Consolidation
    'consolidation', 'accumulation', 'distribution',
    'range_expansion', 'squeeze_breakout', 'volatility_contraction',
  ];

  static bullishPatterns: TAPattern[] = [
    'ascending_triangle', 'double_bottom', 'triple_bottom',
    'inverse_head_and_shoulders', 'falling_wedge', 'bull_flag', 'bull_pennant',
    'ascending_channel', 'cup_and_handle', 'rectangle_bullish', 'rounding_bottom',
    'gartley_bullish', 'butterfly_bullish', 'bat_bullish', 'crab_bullish',
    'support_bounce', 'breakout_up', 'v_bottom', 'accumulation', 'squeeze_breakout',
  ];

  static bearishPatterns: TAPattern[] = [
    'descending_triangle', 'double_top', 'triple_top',
    'head_and_shoulders', 'rising_wedge', 'bear_flag', 'bear_pennant',
    'descending_channel', 'inverse_cup_and_handle', 'rectangle_bearish',
    'gartley_bearish', 'butterfly_bearish', 'bat_bearish', 'crab_bearish',
    'resistance_rejection', 'breakout_down', 'v_top', 'distribution',
  ];

  static selectNewPattern(currentPrice: number, trend: number): PatternState {
    let patternPool: TAPattern[];
    
    if (trend > 0.3) {
      patternPool = this.bullishPatterns;
    } else if (trend < -0.3) {
      patternPool = this.bearishPatterns;
    } else {
      patternPool = this.patterns;
    }
    
    const pattern = patternPool[Math.floor(Math.random() * patternPool.length)];
    const duration = 50 + Math.floor(Math.random() * 50);
    const targetMove = this.getPatternTargetMove(pattern);
    
    return {
      currentPattern: pattern,
      patternProgress: 0,
      patternDuration: duration,
      patternStartPrice: currentPrice,
      patternTargetPrice: currentPrice * (1 + targetMove),
      patternPhase: 'setup',
      priceHistory: [currentPrice],
    };
  }

  static getPatternTargetMove(pattern: TAPattern): number {
    switch (pattern) {
      // Classic Patterns
      case 'ascending_triangle': return 0.03 + Math.random() * 0.05;
      case 'descending_triangle': return -(0.03 + Math.random() * 0.05);
      case 'symmetrical_triangle': return (Math.random() > 0.5 ? 1 : -1) * (0.03 + Math.random() * 0.04);
      case 'double_bottom': return 0.05 + Math.random() * 0.08;
      case 'double_top': return -(0.05 + Math.random() * 0.08);
      case 'triple_bottom': return 0.06 + Math.random() * 0.10;
      case 'triple_top': return -(0.06 + Math.random() * 0.10);
      case 'head_and_shoulders': return -(0.08 + Math.random() * 0.12);
      case 'inverse_head_and_shoulders': return 0.08 + Math.random() * 0.12;
      case 'rising_wedge': return -(0.04 + Math.random() * 0.06);
      case 'falling_wedge': return 0.04 + Math.random() * 0.06;
      case 'bull_flag': return 0.02 + Math.random() * 0.04;
      case 'bear_flag': return -(0.02 + Math.random() * 0.04);
      case 'bull_pennant': return 0.03 + Math.random() * 0.05;
      case 'bear_pennant': return -(0.03 + Math.random() * 0.05);
      // Continuation
      case 'ascending_channel': return 0.02 + Math.random() * 0.03;
      case 'descending_channel': return -(0.02 + Math.random() * 0.03);
      case 'horizontal_channel': return (Math.random() - 0.5) * 0.02;
      case 'cup_and_handle': return 0.06 + Math.random() * 0.10;
      case 'inverse_cup_and_handle': return -(0.06 + Math.random() * 0.10);
      case 'rectangle_bullish': return 0.03 + Math.random() * 0.04;
      case 'rectangle_bearish': return -(0.03 + Math.random() * 0.04);
      case 'rounding_bottom': return 0.08 + Math.random() * 0.12;
      // Harmonic Patterns (larger moves)
      case 'gartley_bullish': return 0.05 + Math.random() * 0.08;
      case 'gartley_bearish': return -(0.05 + Math.random() * 0.08);
      case 'butterfly_bullish': return 0.08 + Math.random() * 0.12;
      case 'butterfly_bearish': return -(0.08 + Math.random() * 0.12);
      case 'bat_bullish': return 0.04 + Math.random() * 0.06;
      case 'bat_bearish': return -(0.04 + Math.random() * 0.06);
      case 'crab_bullish': return 0.10 + Math.random() * 0.15;
      case 'crab_bearish': return -(0.10 + Math.random() * 0.15);
      // Reversal & Momentum
      case 'support_bounce': return 0.015 + Math.random() * 0.03;
      case 'resistance_rejection': return -(0.015 + Math.random() * 0.03);
      case 'breakout_up': return 0.08 + Math.random() * 0.12;
      case 'breakout_down': return -(0.08 + Math.random() * 0.12);
      case 'fakeout_up': return -(0.02 + Math.random() * 0.03);
      case 'fakeout_down': return 0.02 + Math.random() * 0.03;
      case 'v_bottom': return 0.06 + Math.random() * 0.08;
      case 'v_top': return -(0.06 + Math.random() * 0.08);
      // Consolidation
      case 'consolidation': return (Math.random() - 0.5) * 0.02;
      case 'accumulation': return 0.04 + Math.random() * 0.06;
      case 'distribution': return -(0.04 + Math.random() * 0.06);
      case 'range_expansion': return (Math.random() > 0.5 ? 1 : -1) * (0.05 + Math.random() * 0.08);
      case 'squeeze_breakout': return 0.06 + Math.random() * 0.10;
      case 'volatility_contraction': return (Math.random() - 0.5) * 0.015;
      default: return 0;
    }
  }

  static calculatePatternPrice(state: PatternState, noise: number): number {
    const progress = state.patternProgress / 100;
    const { currentPattern, patternStartPrice, patternTargetPrice } = state;
    const totalMove = patternTargetPrice - patternStartPrice;
    
    let patternPrice: number;
    
    switch (currentPattern) {
      // === CLASSIC TRIANGLES ===
      case 'ascending_triangle': {
        if (progress < 0.7) {
          const oscillation = Math.sin(progress * Math.PI * 4);
          const supportRise = progress * 0.3;
          patternPrice = patternStartPrice * (1 + supportRise * 0.02 + oscillation * 0.015 * (1 - progress));
        } else {
          const breakoutProgress = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * breakoutProgress;
        }
        break;
      }
      
      case 'descending_triangle': {
        if (progress < 0.7) {
          const oscillation = Math.sin(progress * Math.PI * 4);
          const resistanceFall = progress * 0.3;
          patternPrice = patternStartPrice * (1 - resistanceFall * 0.02 + oscillation * 0.015 * (1 - progress));
        } else {
          const breakoutProgress = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * breakoutProgress;
        }
        break;
      }

      case 'symmetrical_triangle': {
        if (progress < 0.75) {
          const amplitude = 0.03 * (1 - progress);
          patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 5) * amplitude);
        } else {
          const breakoutProgress = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice + totalMove * breakoutProgress;
        }
        break;
      }
      
      // === DOUBLE/TRIPLE PATTERNS ===
      case 'double_bottom': {
        if (progress < 0.25) {
          patternPrice = patternStartPrice * (1 - 0.05 * (progress / 0.25));
        } else if (progress < 0.5) {
          const phase = (progress - 0.25) / 0.25;
          patternPrice = patternStartPrice * (0.95 + 0.03 * phase);
        } else if (progress < 0.75) {
          const phase = (progress - 0.5) / 0.25;
          patternPrice = patternStartPrice * (0.98 - 0.03 * phase);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice * 0.95 + (patternTargetPrice - patternStartPrice * 0.95) * phase;
        }
        break;
      }
      
      case 'double_top': {
        if (progress < 0.25) {
          patternPrice = patternStartPrice * (1 + 0.05 * (progress / 0.25));
        } else if (progress < 0.5) {
          const phase = (progress - 0.25) / 0.25;
          patternPrice = patternStartPrice * (1.05 - 0.03 * phase);
        } else if (progress < 0.75) {
          const phase = (progress - 0.5) / 0.25;
          patternPrice = patternStartPrice * (1.02 + 0.03 * phase);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice * 1.05 + (patternTargetPrice - patternStartPrice * 1.05) * phase;
        }
        break;
      }

      case 'triple_bottom': {
        if (progress < 0.166) {
          patternPrice = patternStartPrice * (1 - 0.05 * (progress / 0.166));
        } else if (progress < 0.333) {
          const phase = (progress - 0.166) / 0.166;
          patternPrice = patternStartPrice * (0.95 + 0.025 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.333) / 0.166;
          patternPrice = patternStartPrice * (0.975 - 0.025 * phase);
        } else if (progress < 0.666) {
          const phase = (progress - 0.5) / 0.166;
          patternPrice = patternStartPrice * (0.95 + 0.025 * phase);
        } else if (progress < 0.833) {
          const phase = (progress - 0.666) / 0.166;
          patternPrice = patternStartPrice * (0.975 - 0.025 * phase);
        } else {
          const phase = (progress - 0.833) / 0.166;
          patternPrice = patternStartPrice * 0.95 + (patternTargetPrice - patternStartPrice * 0.95) * phase;
        }
        break;
      }

      case 'triple_top': {
        if (progress < 0.166) {
          patternPrice = patternStartPrice * (1 + 0.05 * (progress / 0.166));
        } else if (progress < 0.333) {
          const phase = (progress - 0.166) / 0.166;
          patternPrice = patternStartPrice * (1.05 - 0.025 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.333) / 0.166;
          patternPrice = patternStartPrice * (1.025 + 0.025 * phase);
        } else if (progress < 0.666) {
          const phase = (progress - 0.5) / 0.166;
          patternPrice = patternStartPrice * (1.05 - 0.025 * phase);
        } else if (progress < 0.833) {
          const phase = (progress - 0.666) / 0.166;
          patternPrice = patternStartPrice * (1.025 + 0.025 * phase);
        } else {
          const phase = (progress - 0.833) / 0.166;
          patternPrice = patternStartPrice * 1.05 + (patternTargetPrice - patternStartPrice * 1.05) * phase;
        }
        break;
      }

      // === HEAD AND SHOULDERS ===
      case 'head_and_shoulders': {
        if (progress < 0.15) {
          patternPrice = patternStartPrice * (1 + 0.04 * (progress / 0.15));
        } else if (progress < 0.25) {
          const phase = (progress - 0.15) / 0.1;
          patternPrice = patternStartPrice * (1.04 - 0.02 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.25) / 0.25;
          patternPrice = patternStartPrice * (1.02 + 0.06 * Math.sin(phase * Math.PI));
        } else if (progress < 0.6) {
          const phase = (progress - 0.5) / 0.1;
          patternPrice = patternStartPrice * (1.02 + 0.04 * (1 - phase));
        } else if (progress < 0.75) {
          const phase = (progress - 0.6) / 0.15;
          patternPrice = patternStartPrice * (1.02 + 0.04 * phase);
        } else if (progress < 0.85) {
          const phase = (progress - 0.75) / 0.1;
          patternPrice = patternStartPrice * (1.06 - 0.04 * phase);
        } else {
          const phase = (progress - 0.85) / 0.15;
          patternPrice = patternStartPrice * 1.02 + (patternTargetPrice - patternStartPrice * 1.02) * phase;
        }
        break;
      }

      case 'inverse_head_and_shoulders': {
        if (progress < 0.15) {
          patternPrice = patternStartPrice * (1 - 0.04 * (progress / 0.15));
        } else if (progress < 0.25) {
          const phase = (progress - 0.15) / 0.1;
          patternPrice = patternStartPrice * (0.96 + 0.02 * phase);
        } else if (progress < 0.5) {
          const phase = (progress - 0.25) / 0.25;
          patternPrice = patternStartPrice * (0.98 - 0.06 * Math.sin(phase * Math.PI));
        } else if (progress < 0.6) {
          const phase = (progress - 0.5) / 0.1;
          patternPrice = patternStartPrice * (0.98 - 0.04 * (1 - phase));
        } else if (progress < 0.75) {
          const phase = (progress - 0.6) / 0.15;
          patternPrice = patternStartPrice * (0.98 - 0.04 * phase);
        } else if (progress < 0.85) {
          const phase = (progress - 0.75) / 0.1;
          patternPrice = patternStartPrice * (0.94 + 0.04 * phase);
        } else {
          const phase = (progress - 0.85) / 0.15;
          patternPrice = patternStartPrice * 0.98 + (patternTargetPrice - patternStartPrice * 0.98) * phase;
        }
        break;
      }

      // === WEDGES ===
      case 'rising_wedge': {
        if (progress < 0.7) {
          const uptrend = progress * 0.04;
          const narrowing = Math.sin(progress * Math.PI * 3) * 0.02 * (1 - progress * 0.8);
          patternPrice = patternStartPrice * (1 + uptrend + narrowing);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 1.04 + (patternTargetPrice - patternStartPrice * 1.04) * phase;
        }
        break;
      }

      case 'falling_wedge': {
        if (progress < 0.7) {
          const downtrend = progress * 0.04;
          const narrowing = Math.sin(progress * Math.PI * 3) * 0.02 * (1 - progress * 0.8);
          patternPrice = patternStartPrice * (1 - downtrend + narrowing);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 0.96 + (patternTargetPrice - patternStartPrice * 0.96) * phase;
        }
        break;
      }

      // === FLAGS & PENNANTS ===
      case 'bull_flag': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 + 0.04 * (progress / 0.2));
        } else if (progress < 0.7) {
          const phase = (progress - 0.2) / 0.5;
          patternPrice = patternStartPrice * (1.04 - 0.02 * phase + Math.sin(phase * Math.PI * 2) * 0.005);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 1.02 + (patternTargetPrice - patternStartPrice * 1.02) * phase;
        }
        break;
      }
      
      case 'bear_flag': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 - 0.04 * (progress / 0.2));
        } else if (progress < 0.7) {
          const phase = (progress - 0.2) / 0.5;
          patternPrice = patternStartPrice * (0.96 + 0.02 * phase + Math.sin(phase * Math.PI * 2) * 0.005);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 0.98 + (patternTargetPrice - patternStartPrice * 0.98) * phase;
        }
        break;
      }

      case 'bull_pennant': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 + 0.05 * (progress / 0.2));
        } else if (progress < 0.65) {
          const phase = (progress - 0.2) / 0.45;
          const amplitude = 0.02 * (1 - phase);
          patternPrice = patternStartPrice * (1.05 - 0.02 * phase + Math.sin(phase * Math.PI * 3) * amplitude);
        } else {
          const phase = (progress - 0.65) / 0.35;
          patternPrice = patternStartPrice * 1.03 + (patternTargetPrice - patternStartPrice * 1.03) * phase;
        }
        break;
      }

      case 'bear_pennant': {
        if (progress < 0.2) {
          patternPrice = patternStartPrice * (1 - 0.05 * (progress / 0.2));
        } else if (progress < 0.65) {
          const phase = (progress - 0.2) / 0.45;
          const amplitude = 0.02 * (1 - phase);
          patternPrice = patternStartPrice * (0.95 + 0.02 * phase + Math.sin(phase * Math.PI * 3) * amplitude);
        } else {
          const phase = (progress - 0.65) / 0.35;
          patternPrice = patternStartPrice * 0.97 + (patternTargetPrice - patternStartPrice * 0.97) * phase;
        }
        break;
      }

      // === CHANNELS ===
      case 'ascending_channel': {
        const uptrend = progress * 0.04;
        const oscillation = Math.sin(progress * Math.PI * 4) * 0.015;
        patternPrice = patternStartPrice * (1 + uptrend + oscillation);
        if (progress > 0.85) {
          const phase = (progress - 0.85) / 0.15;
          patternPrice = patternStartPrice * (1 + 0.04) + totalMove * phase * 0.5;
        }
        break;
      }

      case 'descending_channel': {
        const downtrend = progress * 0.04;
        const oscillation = Math.sin(progress * Math.PI * 4) * 0.015;
        patternPrice = patternStartPrice * (1 - downtrend + oscillation);
        if (progress > 0.85) {
          const phase = (progress - 0.85) / 0.15;
          patternPrice = patternStartPrice * (1 - 0.04) + totalMove * phase * 0.5;
        }
        break;
      }

      case 'horizontal_channel': {
        const oscillation = Math.sin(progress * Math.PI * 5) * 0.025;
        patternPrice = patternStartPrice * (1 + oscillation);
        if (progress > 0.9) {
          const phase = (progress - 0.9) / 0.1;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      // === CUP AND HANDLE ===
      case 'cup_and_handle': {
        if (progress < 0.5) {
          const cupPhase = progress / 0.5;
          const cupDepth = 0.08 * Math.sin(cupPhase * Math.PI);
          patternPrice = patternStartPrice * (1 - cupDepth);
        } else if (progress < 0.7) {
          const handlePhase = (progress - 0.5) / 0.2;
          patternPrice = patternStartPrice * (1 - 0.02 * Math.sin(handlePhase * Math.PI));
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'inverse_cup_and_handle': {
        if (progress < 0.5) {
          const cupPhase = progress / 0.5;
          const cupHeight = 0.08 * Math.sin(cupPhase * Math.PI);
          patternPrice = patternStartPrice * (1 + cupHeight);
        } else if (progress < 0.7) {
          const handlePhase = (progress - 0.5) / 0.2;
          patternPrice = patternStartPrice * (1 + 0.02 * Math.sin(handlePhase * Math.PI));
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      // === RECTANGLES ===
      case 'rectangle_bullish': {
        if (progress < 0.75) {
          const oscillation = Math.sin(progress * Math.PI * 4) * 0.02;
          patternPrice = patternStartPrice * (1 + oscillation);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'rectangle_bearish': {
        if (progress < 0.75) {
          const oscillation = Math.sin(progress * Math.PI * 4) * 0.02;
          patternPrice = patternStartPrice * (1 + oscillation);
        } else {
          const phase = (progress - 0.75) / 0.25;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'rounding_bottom': {
        if (progress < 0.7) {
          const curve = Math.cos(progress / 0.7 * Math.PI);
          patternPrice = patternStartPrice * (1 - 0.06 * (1 - curve) / 2);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 0.97 + (patternTargetPrice - patternStartPrice * 0.97) * phase;
        }
        break;
      }

      // === HARMONIC PATTERNS ===
      case 'gartley_bullish': {
        if (progress < 0.236) {
          patternPrice = patternStartPrice * (1 - 0.618 * 0.05 * (progress / 0.236));
        } else if (progress < 0.382) {
          const phase = (progress - 0.236) / 0.146;
          patternPrice = patternStartPrice * (0.969 + 0.886 * 0.031 * phase);
        } else if (progress < 0.618) {
          const phase = (progress - 0.382) / 0.236;
          patternPrice = patternStartPrice * (0.996 - 0.786 * 0.031 * phase);
        } else if (progress < 0.786) {
          const phase = (progress - 0.618) / 0.168;
          patternPrice = patternStartPrice * (0.972 + 0.05 * phase);
        } else {
          const phase = (progress - 0.786) / 0.214;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'gartley_bearish': {
        if (progress < 0.236) {
          patternPrice = patternStartPrice * (1 + 0.618 * 0.05 * (progress / 0.236));
        } else if (progress < 0.382) {
          const phase = (progress - 0.236) / 0.146;
          patternPrice = patternStartPrice * (1.031 - 0.886 * 0.031 * phase);
        } else if (progress < 0.618) {
          const phase = (progress - 0.382) / 0.236;
          patternPrice = patternStartPrice * (1.004 + 0.786 * 0.031 * phase);
        } else if (progress < 0.786) {
          const phase = (progress - 0.618) / 0.168;
          patternPrice = patternStartPrice * (1.028 - 0.05 * phase);
        } else {
          const phase = (progress - 0.786) / 0.214;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'butterfly_bullish':
      case 'butterfly_bearish': {
        const isBullish = currentPattern === 'butterfly_bullish';
        const dir = isBullish ? -1 : 1;
        if (progress < 0.236) {
          patternPrice = patternStartPrice * (1 + dir * 0.786 * 0.06 * (progress / 0.236));
        } else if (progress < 0.5) {
          const phase = (progress - 0.236) / 0.264;
          patternPrice = patternStartPrice * (1 + dir * 0.047 * (1 - 0.886 * phase));
        } else if (progress < 0.786) {
          const phase = (progress - 0.5) / 0.286;
          patternPrice = patternStartPrice * (1 + dir * 0.005 + dir * 1.27 * 0.047 * phase);
        } else {
          const phase = (progress - 0.786) / 0.214;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'bat_bullish':
      case 'bat_bearish': {
        const isBullish = currentPattern === 'bat_bullish';
        const dir = isBullish ? -1 : 1;
        if (progress < 0.382) {
          patternPrice = patternStartPrice * (1 + dir * 0.382 * 0.04 * (progress / 0.382));
        } else if (progress < 0.5) {
          const phase = (progress - 0.382) / 0.118;
          patternPrice = patternStartPrice * (1 + dir * 0.015 * (1 - 0.886 * phase));
        } else if (progress < 0.886) {
          const phase = (progress - 0.5) / 0.386;
          patternPrice = patternStartPrice * (1 + dir * 0.002 + dir * 0.886 * 0.04 * phase);
        } else {
          const phase = (progress - 0.886) / 0.114;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'crab_bullish':
      case 'crab_bearish': {
        const isBullish = currentPattern === 'crab_bullish';
        const dir = isBullish ? -1 : 1;
        if (progress < 0.382) {
          patternPrice = patternStartPrice * (1 + dir * 0.618 * 0.06 * (progress / 0.382));
        } else if (progress < 0.618) {
          const phase = (progress - 0.382) / 0.236;
          patternPrice = patternStartPrice * (1 + dir * 0.037 * (1 - 0.886 * phase));
        } else if (progress < 0.886) {
          const phase = (progress - 0.618) / 0.268;
          patternPrice = patternStartPrice * (1 + dir * 0.004 + dir * 1.618 * 0.037 * phase);
        } else {
          const phase = (progress - 0.886) / 0.114;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      // === REVERSAL & MOMENTUM ===
      case 'support_bounce':
      case 'resistance_rejection': {
        const eased = Math.sin(progress * Math.PI / 2);
        patternPrice = patternStartPrice + totalMove * eased;
        break;
      }
      
      case 'breakout_up':
      case 'breakout_down': {
        if (progress < 0.6) {
          const amplitude = 0.01;
          patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 8) * amplitude);
        } else {
          const phase = (progress - 0.6) / 0.4;
          const acceleration = phase * phase;
          patternPrice = patternStartPrice + totalMove * acceleration;
        }
        break;
      }

      case 'fakeout_up': {
        if (progress < 0.3) {
          patternPrice = patternStartPrice * (1 + 0.04 * (progress / 0.3));
        } else if (progress < 0.5) {
          const phase = (progress - 0.3) / 0.2;
          patternPrice = patternStartPrice * (1.04 - 0.01 * phase);
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 1.03 + (patternTargetPrice - patternStartPrice * 1.03) * phase;
        }
        break;
      }

      case 'fakeout_down': {
        if (progress < 0.3) {
          patternPrice = patternStartPrice * (1 - 0.04 * (progress / 0.3));
        } else if (progress < 0.5) {
          const phase = (progress - 0.3) / 0.2;
          patternPrice = patternStartPrice * (0.96 + 0.01 * phase);
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 0.97 + (patternTargetPrice - patternStartPrice * 0.97) * phase;
        }
        break;
      }

      case 'v_bottom': {
        if (progress < 0.5) {
          patternPrice = patternStartPrice * (1 - 0.08 * (progress / 0.5));
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 0.92 + (patternTargetPrice - patternStartPrice * 0.92) * phase;
        }
        break;
      }

      case 'v_top': {
        if (progress < 0.5) {
          patternPrice = patternStartPrice * (1 + 0.08 * (progress / 0.5));
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice * 1.08 + (patternTargetPrice - patternStartPrice * 1.08) * phase;
        }
        break;
      }

      // === CONSOLIDATION PATTERNS ===
      case 'consolidation': {
        const amplitude = 0.02 * (1 - progress * 0.7);
        patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 6) * amplitude);
        break;
      }

      case 'accumulation': {
        if (progress < 0.7) {
          const drift = progress * 0.01;
          const oscillation = Math.sin(progress * Math.PI * 5) * 0.015 * (1 - progress * 0.5);
          patternPrice = patternStartPrice * (1 + drift + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 1.01 + (patternTargetPrice - patternStartPrice * 1.01) * phase;
        }
        break;
      }

      case 'distribution': {
        if (progress < 0.7) {
          const drift = progress * 0.01;
          const oscillation = Math.sin(progress * Math.PI * 5) * 0.015 * (1 - progress * 0.5);
          patternPrice = patternStartPrice * (1 + drift + oscillation);
        } else {
          const phase = (progress - 0.7) / 0.3;
          patternPrice = patternStartPrice * 1.01 + (patternTargetPrice - patternStartPrice * 1.01) * phase;
        }
        break;
      }

      case 'range_expansion': {
        if (progress < 0.5) {
          const amplitude = 0.015 + progress * 0.02;
          patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 4) * amplitude);
        } else {
          const phase = (progress - 0.5) / 0.5;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }

      case 'squeeze_breakout': {
        if (progress < 0.7) {
          const amplitude = 0.02 * (1 - progress / 0.7);
          patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 6) * amplitude);
        } else {
          const phase = (progress - 0.7) / 0.3;
          const explosive = phase * phase * phase;
          patternPrice = patternStartPrice + totalMove * explosive;
        }
        break;
      }

      case 'volatility_contraction': {
        const amplitude = 0.025 * (1 - progress * 0.9);
        patternPrice = patternStartPrice * (1 + Math.sin(progress * Math.PI * 8) * amplitude);
        if (progress > 0.9) {
          const phase = (progress - 0.9) / 0.1;
          patternPrice = patternStartPrice + totalMove * phase;
        }
        break;
      }
      
      default:
        patternPrice = patternStartPrice;
    }
    
    const noiseAmount = patternPrice * noise * 0.003;
    return patternPrice + noiseAmount;
  }

  static updatePatternState(state: PatternState, currentPrice: number): PatternState {
    const newProgress = state.patternProgress + (100 / state.patternDuration);
    
    let phase: 'setup' | 'trigger' | 'execution' | 'completion' = 'setup';
    if (newProgress > 25) phase = 'trigger';
    if (newProgress > 60) phase = 'execution';
    if (newProgress > 90) phase = 'completion';
    
    const priceHistory = [...state.priceHistory, currentPrice].slice(-100);
    
    return {
      ...state,
      patternProgress: newProgress,
      patternPhase: phase,
      priceHistory,
    };
  }
}

// ============== MATH UTILITIES ==============
function gaussianRandom(mean = 0, stdDev = 1): number {
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z0 * stdDev + mean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundToTick(price: number, tickSize: number): number {
  return Math.round(price / tickSize) * tickSize;
}

// ============== ULTRA-DENSE ORDER BOOK BUILDER ==============
class UltraDenseOrderBook {
  static build(
    lastTradedPrice: number,
    sentiment: number,
    volatility: number
  ): { buyOrders: any[]; sellOrders: any[] } {
    const buyOrders: any[] = [];
    const sellOrders: any[] = [];
    
    const halfSpread = lastTradedPrice * SPREAD_CONFIG.MAX_SPREAD_PERCENT / 2;
    const tickSize = Math.max(SPREAD_CONFIG.TICK_SIZE, lastTradedPrice * 0.00001);
    
    const bestBid = roundToTick(lastTradedPrice - halfSpread, tickSize);
    const bestAsk = roundToTick(lastTradedPrice + halfSpread, tickSize);
    const levelIncrement = lastTradedPrice * SPREAD_CONFIG.LEVEL_INCREMENT_PERCENT;
    
    for (let i = 0; i < SPREAD_CONFIG.LEVELS_PER_SIDE; i++) {
      const depth = i * levelIncrement;
      const baseSizeMultiplier = Math.exp(-i * 0.05) * (0.7 + Math.random() * 0.6);
      const buyBias = 1 + sentiment * 0.2;
      const sellBias = 1 - sentiment * 0.2;
      const volMultiplier = 1 + volatility * 2;
      
      const buyPrice = roundToTick(bestBid - depth, tickSize);
      const sellPrice = roundToTick(bestAsk + depth, tickSize);
      
      const baseUsd = SPREAD_CONFIG.BASE_ORDER_USD * baseSizeMultiplier * volMultiplier;
      const buyAmount = (baseUsd * buyBias) / buyPrice;
      const sellAmount = (baseUsd * sellBias) / sellPrice;
      
      const ordersAtLevel = i < 5 ? 3 : (i < 15 ? 2 : 1);
      
      for (let j = 0; j < ordersAtLevel; j++) {
        const priceJitter = (Math.random() - 0.5) * tickSize * 0.5;
        const sizeJitter = 0.8 + Math.random() * 0.4;
        
        buyOrders.push({
          user_id: VIRTUAL_BOT_IDS[(i + j) % VIRTUAL_BOT_IDS.length],
          side: 'buy',
          order_type: 'limit',
          price: roundToTick(buyPrice + priceJitter, tickSize),
          amount: buyAmount * sizeJitter,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
        
        sellOrders.push({
          user_id: VIRTUAL_BOT_IDS[(i + j + 5) % VIRTUAL_BOT_IDS.length],
          side: 'sell',
          order_type: 'limit',
          price: roundToTick(sellPrice + priceJitter, tickSize),
          amount: sellAmount * sizeJitter,
          filled_amount: 0,
          is_bot: true,
          status: 'open',
        });
      }
    }
    
    for (let i = 0; i < 3; i++) {
      const whaleDepth = (15 + i * 5) * levelIncrement;
      const whaleSize = SPREAD_CONFIG.BASE_ORDER_USD * SPREAD_CONFIG.WHALE_MULTIPLIER / lastTradedPrice;
      
      buyOrders.push({
        user_id: VIRTUAL_BOT_IDS[0],
        side: 'buy',
        order_type: 'limit',
        price: roundToTick(bestBid - whaleDepth, tickSize),
        amount: whaleSize * (0.8 + Math.random() * 0.4),
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
      
      sellOrders.push({
        user_id: VIRTUAL_BOT_IDS[1],
        side: 'sell',
        order_type: 'limit',
        price: roundToTick(bestAsk + whaleDepth, tickSize),
        amount: whaleSize * (0.8 + Math.random() * 0.4),
        filled_amount: 0,
        is_bot: true,
        status: 'open',
      });
    }
    
    buyOrders.sort((a, b) => b.price - a.price);
    sellOrders.sort((a, b) => a.price - b.price);
    
    return { buyOrders, sellOrders };
  }
}

// ============== TRADE GENERATOR ==============
class RealisticTradeGenerator {
  static generateTrades(
    lastPrice: number,
    patternPrice: number,
    sentiment: number,
    volatility: number
  ): any[] {
    const trades: any[] = [];
    const tradeCount = Math.floor(3 + volatility * 10 + Math.random() * 5);
    
    let currentPrice = lastPrice;
    const targetDelta = patternPrice - lastPrice;
    const stepDelta = targetDelta / (tradeCount + 1);
    
    for (let i = 0; i < tradeCount; i++) {
      const noise = gaussianRandom(0, Math.abs(stepDelta) * 0.3);
      currentPrice += stepDelta + noise;
      
      const sizeZ = Math.abs(gaussianRandom(0, 1));
      const baseUsd = 20 * Math.exp(sizeZ * 0.7);
      const amount = baseUsd / currentPrice;
      
      const buyProb = 0.5 + sentiment * 0.1;
      const isBuy = Math.random() < buyProb;
      
      const buyerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      let sellerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      while (sellerId === buyerId) {
        sellerId = VIRTUAL_BOT_IDS[Math.floor(Math.random() * VIRTUAL_BOT_IDS.length)];
      }
      
      trades.push({
        price: currentPrice,
        amount,
        total: currentPrice * amount,
        buyer_id: isBuy ? buyerId : sellerId,
        seller_id: isBuy ? sellerId : buyerId,
      });
    }
    
    return trades;
  }
}

// ============== ORACLE PRICE FETCHER ==============
class PriceOracle {
  private static cache: Map<string, { price: number; timestamp: number }> = new Map();
  
  static async getGlobalPrice(symbol: string): Promise<number | null> {
    const cached = this.cache.get(symbol);
    if (cached && Date.now() - cached.timestamp < 60000) {
      return cached.price;
    }
    
    try {
      const symbolMap: Record<string, string> = {
        'BTC': 'bitcoin',
        'ETH': 'ethereum',
        'SOL': 'solana',
        'DOGE': 'dogecoin',
        'XRP': 'ripple',
      };
      
      const coinId = symbolMap[symbol.toUpperCase()];
      if (!coinId) return null;
      
      const response = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`,
        { headers: { 'Accept': 'application/json' } }
      );
      
      if (!response.ok) return null;
      
      const data = await response.json();
      const price = data[coinId]?.usd;
      
      if (price) {
        this.cache.set(symbol, { price, timestamp: Date.now() });
        console.log(`[Oracle] ${symbol}: $${price}`);
        return price;
      }
      
      return null;
    } catch {
      return null;
    }
  }
  
  static correctPrice(localPrice: number, oraclePrice: number | null, maxDeviation = 0.15): number {
    if (!oraclePrice) return localPrice;
    
    const deviation = (localPrice - oraclePrice) / oraclePrice;
    
    if (Math.abs(deviation) > maxDeviation) {
      console.log(`[Oracle] EXTREME deviation ${(deviation * 100).toFixed(2)}% - snapping to oracle`);
      return oraclePrice;
    }
    
    if (Math.abs(deviation) > maxDeviation * 0.7) {
      const correction = (oraclePrice - localPrice) * 0.3;
      console.log(`[Oracle] Correcting ${(deviation * 100).toFixed(2)}% deviation`);
      return localPrice + correction;
    }
    
    return localPrice;
  }
}

// ============== MARKET STATE ==============
interface MarketState {
  sentiment: number;
  volatility: number;
  trend: number;
  patternState: PatternState | null;
}

// ============== MAIN HANDLER ==============
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    const { data: tokens } = await supabase.from('tokens').select('*').eq('status', 'listed');
    
    if (!tokens || tokens.length === 0) {
      return new Response(JSON.stringify({ message: 'No tokens' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let totalOrders = 0;
    let totalTrades = 0;
    const results: any[] = [];

    for (const token of tokens) {
      const currentPrice = parseFloat(String(token.current_price || 0.0001));
      const tokenConfig = (token.algorithm_config as any) || {};
      
      console.log(`[MM v3] ${token.symbol} @ $${currentPrice.toFixed(2)}`);

      const savedState = tokenConfig.market_state || {};
      let marketState: MarketState = {
        sentiment: savedState.sentiment ?? 0,
        volatility: savedState.volatility ?? 0.02,
        trend: savedState.trend ?? 0,
        patternState: savedState.patternState ?? null,
      };

      const { data: lastTrade } = await supabase
        .from('trades')
        .select('price')
        .eq('token_id', token.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      
      const lastTradedPrice = lastTrade ? parseFloat(String(lastTrade.price)) : currentPrice;

      const oraclePrice = await PriceOracle.getGlobalPrice(token.symbol);
      let anchorPrice = PriceOracle.correctPrice(lastTradedPrice, oraclePrice);

      if (!marketState.patternState || marketState.patternState.patternProgress >= 100) {
        console.log(`[MM v3] ${token.symbol}: Selecting new TA pattern...`);
        marketState.patternState = TAPatternEngine.selectNewPattern(anchorPrice, marketState.trend);
        console.log(`[MM v3] ${token.symbol}: Pattern=${marketState.patternState.currentPattern}, Target=${(marketState.patternState.patternTargetPrice / anchorPrice * 100 - 100).toFixed(2)}%`);
      }

      const noise = gaussianRandom();
      const patternPrice = TAPatternEngine.calculatePatternPrice(marketState.patternState, noise);
      
      marketState.patternState = TAPatternEngine.updatePatternState(marketState.patternState, patternPrice);

      const priceChange = (patternPrice - anchorPrice) / anchorPrice;
      marketState.sentiment = clamp(marketState.sentiment * 0.9 + priceChange * 5, -1, 1);
      marketState.trend = clamp(marketState.trend * 0.95 + priceChange * 2, -1, 1);
      marketState.volatility = clamp(0.01 + Math.abs(priceChange) * 2, 0.005, 0.1);

      await supabase
        .from('orders')
        .delete()
        .eq('token_id', token.id)
        .eq('is_bot', true)
        .in('status', ['open', 'partial']);

      const orderBookAnchor = patternPrice;
      const { buyOrders, sellOrders } = UltraDenseOrderBook.build(
        orderBookAnchor,
        marketState.sentiment,
        marketState.volatility
      );
      
      const allOrders = [...buyOrders, ...sellOrders].map(o => ({
        ...o,
        token_id: token.id,
      }));

      if (allOrders.length > 0) {
        const { error } = await supabase.from('orders').insert(allOrders);
        if (!error) {
          totalOrders += allOrders.length;
        } else {
          console.error('[MM v3] Order insert error:', error);
        }
      }

      const bestBid = buyOrders[0]?.price || 0;
      const bestAsk = sellOrders[0]?.price || 0;
      const spreadPct = bestAsk > 0 && bestBid > 0 ? ((bestAsk - bestBid) / orderBookAnchor * 100).toFixed(4) : 'N/A';
      console.log(`[MM v3] ${token.symbol}: Spread=${spreadPct}%, Bid=$${bestBid.toFixed(2)}, Ask=$${bestAsk.toFixed(2)}, Orders=${allOrders.length}`);

      const trades = RealisticTradeGenerator.generateTrades(
        anchorPrice,
        patternPrice,
        marketState.sentiment,
        marketState.volatility
      );
      
      let finalPrice = patternPrice;
      
      for (const trade of trades) {
        const { error } = await supabase.from('trades').insert({
          token_id: token.id,
          buyer_id: trade.buyer_id,
          seller_id: trade.seller_id,
          price: trade.price,
          amount: trade.amount,
          total: trade.total,
        });
        
        if (!error) {
          totalTrades++;
          finalPrice = trade.price;
        }
      }

      const newVolume = parseFloat(String(token.volume_24h || 0)) + 
        trades.reduce((sum, t) => sum + t.total, 0);
      
      await supabase
        .from('tokens')
        .update({
          current_price: finalPrice,
          market_price: finalPrice,
          volume_24h: newVolume,
          algorithm_config: {
            ...tokenConfig,
            market_state: marketState,
          },
        })
        .eq('id', token.id);

      console.log(`[MM v3] ${token.symbol}: Pattern=${marketState.patternState.currentPattern}(${marketState.patternState.patternProgress.toFixed(0)}%), Trades=${trades.length}, FinalPrice=$${finalPrice.toFixed(2)}`);
      
      results.push({
        token: token.symbol,
        pattern: marketState.patternState.currentPattern,
        patternProgress: marketState.patternState.patternProgress,
        sentiment: marketState.sentiment,
        spread: spreadPct,
        orders: allOrders.length,
        trades: trades.length,
        price: finalPrice,
      });
    }

    return new Response(JSON.stringify({ 
      success: true, 
      orders: totalOrders, 
      trades: totalTrades,
      results,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
    
  } catch (error) {
    console.error('[MM v3] Error:', error);
    return new Response(JSON.stringify({ error: String(error) }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
