import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// ============= TIERED PAYOUT STRUCTURE =============
// Small Group (5-10 users): 1 winner
// - 10 users: Winner 70%, App Fee 10%, Admin Profit 20%
// - 5 users: Winner 80%, Admin Profit + Fee 20%
//
// Large Group (100+ users): 20 winners (20% of participants)
// - 1st Prize (1 person): 30%
// - 2nd Prize (2 people): 15% (7.5% each)
// - 3rd Prize (5 people): 10% (2% each)
// - Consolation (12 people): 15% (1.25% each)
// - App Maintenance: 10%
// - Admin Profit: 20%

interface Winner {
  userId: string;
  prize: number;
  rank: string;
  ticketCount: number;
}

interface LotteryEntry {
  user_id: string;
  ticket_count: number;
}

function calculatePayouts(potAmount: number, uniqueUsers: number, userTicketCounts: Record<string, number>): { winners: Winner[], adminProfit: number, appFee: number } {
  const winners: Winner[] = [];
  let adminProfit = 0;
  let appFee = 0;

  // Get sorted list of users by ticket count (more tickets = higher chance)
  const sortedUsers = Object.entries(userTicketCounts)
    .sort((a, b) => b[1] - a[1]);

  const totalTickets = sortedUsers.reduce((sum, [_, count]) => sum + count, 0);

  // Weighted random selection function
  const selectRandomWinner = (excludeIds: string[] = []): { userId: string; ticketCount: number } | null => {
    const eligibleUsers = sortedUsers.filter(([id]) => !excludeIds.includes(id));
    if (eligibleUsers.length === 0) return null;

    const eligibleTickets = eligibleUsers.reduce((sum, [_, count]) => sum + count, 0);
    const randomIndex = Math.floor(Math.random() * eligibleTickets);
    
    let currentIndex = 0;
    for (const [userId, count] of eligibleUsers) {
      if (randomIndex < currentIndex + count) {
        return { userId, ticketCount: count };
      }
      currentIndex += count;
    }
    return eligibleUsers.length > 0 
      ? { userId: eligibleUsers[0][0], ticketCount: eligibleUsers[0][1] } 
      : null;
  };

  console.log(`[Lottery] Calculating payouts: ${uniqueUsers} unique users, pot: $${potAmount}`);

  if (uniqueUsers >= 100) {
    // ============= LARGE GROUP (100+ users) =============
    console.log('[Lottery] Large group payout (100+ users)');

    adminProfit = potAmount * 0.20;
    appFee = potAmount * 0.10;
    const prizePool = potAmount * 0.70;

    const selectedWinners: string[] = [];

    // 1st Prize (1 person) - 30% of prize pool
    const first = selectRandomWinner(selectedWinners);
    if (first) {
      selectedWinners.push(first.userId);
      winners.push({
        userId: first.userId,
        prize: prizePool * 0.30,
        rank: '1st',
        ticketCount: first.ticketCount
      });
    }

    // 2nd Prize (2 people) - 15% of prize pool (7.5% each)
    for (let i = 0; i < 2; i++) {
      const second = selectRandomWinner(selectedWinners);
      if (second) {
        selectedWinners.push(second.userId);
        winners.push({
          userId: second.userId,
          prize: prizePool * 0.075,
          rank: '2nd',
          ticketCount: second.ticketCount
        });
      }
    }

    // 3rd Prize (5 people) - 10% of prize pool (2% each)
    for (let i = 0; i < 5; i++) {
      const third = selectRandomWinner(selectedWinners);
      if (third) {
        selectedWinners.push(third.userId);
        winners.push({
          userId: third.userId,
          prize: prizePool * 0.02,
          rank: '3rd',
          ticketCount: third.ticketCount
        });
      }
    }

    // Consolation Prize (12 people) - 15% of prize pool (1.25% each)
    for (let i = 0; i < 12; i++) {
      const consolation = selectRandomWinner(selectedWinners);
      if (consolation) {
        selectedWinners.push(consolation.userId);
        winners.push({
          userId: consolation.userId,
          prize: prizePool * 0.0125,
          rank: 'Consolation',
          ticketCount: consolation.ticketCount
        });
      }
    }

  } else if (uniqueUsers >= 10) {
    // ============= MEDIUM GROUP (10-99 users) =============
    console.log('[Lottery] Medium group payout (10-99 users)');

    adminProfit = potAmount * 0.20;
    appFee = potAmount * 0.10;

    const winner = selectRandomWinner();
    if (winner) {
      winners.push({
        userId: winner.userId,
        prize: potAmount * 0.70,
        rank: '1st',
        ticketCount: winner.ticketCount
      });
    }

  } else if (uniqueUsers >= 5) {
    // ============= SMALL GROUP (5-9 users) =============
    console.log('[Lottery] Small group payout (5-9 users)');

    adminProfit = potAmount * 0.20;

    const winner = selectRandomWinner();
    if (winner) {
      winners.push({
        userId: winner.userId,
        prize: potAmount * 0.80,
        rank: '1st',
        ticketCount: winner.ticketCount
      });
    }

  } else if (uniqueUsers >= 2) {
    // ============= MICRO GROUP (2-4 users) =============
    console.log('[Lottery] Micro group payout (2-4 users)');

    adminProfit = potAmount * 0.15;

    const winner = selectRandomWinner();
    if (winner) {
      winners.push({
        userId: winner.userId,
        prize: potAmount * 0.85,
        rank: '1st',
        ticketCount: winner.ticketCount
      });
    }

  } else if (uniqueUsers === 1) {
    // ============= SINGLE USER =============
    console.log('[Lottery] Single user - refund mode');

    adminProfit = potAmount * 0.10;
    const userId = sortedUsers[0][0];
    winners.push({
      userId,
      prize: potAmount * 0.90,
      rank: 'Refund',
      ticketCount: sortedUsers[0][1]
    });
  }

  console.log(`[Lottery] Winners: ${winners.length}, Admin: $${adminProfit.toFixed(2)}, AppFee: $${appFee.toFixed(2)}`);
  return { winners, adminProfit, appFee };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  );

  try {
    console.log('[Lottery] Starting lottery draw process...');
    
    // ============= STEP 0: CLEANUP & RACE CONDITION PREVENTION =============
    
    // 0.1: Check if we JUST created a round (within 5 seconds) to prevent race condition
    const fiveSecondsAgo = new Date(Date.now() - 5000).toISOString();
    const { data: recentlyCreatedRound } = await supabaseClient
      .from('lottery_rounds')
      .select('id, round_number')
      .eq('status', 'active')
      .gte('end_time', new Date().toISOString()) // Still has time left
      .gte('created_at', fiveSecondsAgo) // Created within last 5 seconds
      .limit(1)
      .maybeSingle();

    if (recentlyCreatedRound) {
      console.log(`[Lottery] Round ${recentlyCreatedRound.round_number} was just created, skipping to prevent duplicate`);
      return new Response(JSON.stringify({
        success: true,
        message: 'Round already created recently',
        round: recentlyCreatedRound.round_number
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    
    // 0.2: Close ALL duplicate active rounds, keep only the newest one
    const { data: allActiveRounds } = await supabaseClient
      .from('lottery_rounds')
      .select('id, round_number, created_at')
      .eq('status', 'active')
      .order('created_at', { ascending: false });

    if (allActiveRounds && allActiveRounds.length > 1) {
      console.log(`[Lottery] Found ${allActiveRounds.length} active rounds, keeping only newest`);
      const toFinish = allActiveRounds.slice(1).map(r => r.id);
      await supabaseClient
        .from('lottery_rounds')
        .update({ status: 'finished' })
        .in('id', toFinish);
      console.log(`[Lottery] Closed ${toFinish.length} duplicate active rounds`);
    }

    // 0.3: Close any round that ended > 10 minutes ago (stale cleanup)
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const { data: staleRounds } = await supabaseClient
      .from('lottery_rounds')
      .select('id')
      .eq('status', 'active')
      .lt('end_time', tenMinutesAgo);
    
    if (staleRounds && staleRounds.length > 0) {
      console.log(`[Lottery] Closing ${staleRounds.length} stale rounds (ended > 10 min ago)`);
      await supabaseClient
        .from('lottery_rounds')
        .update({ status: 'finished' })
        .in('id', staleRounds.map(r => r.id));
    }
    
    // ============= STEP 1: IDENTIFY ACTIVE ROUND THAT HAS ENDED =============
    const { data: activeRound, error: roundError } = await supabaseClient
      .from('lottery_rounds')
      .select('*')
      .eq('status', 'active')
      .lte('end_time', new Date().toISOString())
      .order('round_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (roundError) {
      console.error('[Lottery] Error fetching active round:', roundError);
      throw roundError;
    }

    if (!activeRound) {
      // Check if there's an active round that hasn't ended yet
      const { data: ongoingRound } = await supabaseClient
        .from('lottery_rounds')
        .select('*')
        .eq('status', 'active')
        .gt('end_time', new Date().toISOString())
        .limit(1)
        .maybeSingle();

      if (ongoingRound) {
        console.log(`[Lottery] Round ${ongoingRound.round_number} still active, not yet time to draw`);
        return new Response(JSON.stringify({ 
          success: true, 
          message: 'Round still active',
          round: ongoingRound.round_number,
          endsAt: ongoingRound.end_time
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // No active round at all, create one
      const { data: lastRound } = await supabaseClient
        .from('lottery_rounds')
        .select('round_number')
        .order('round_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      const newRoundNumber = (lastRound?.round_number || 0) + 1;
      
      // Create new round with pot = 0 (fresh start, no carry-over for new rounds)
      const { error: insertError } = await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: newRoundNumber,
          pot_amount: 0, // CRITICAL: New rounds start with $0
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
          status: 'active',
          prize_claimed: false,
          prize_amount: 0,
        });

      // Handle duplicate round_number error (race condition)
      if (insertError?.code === '23505') {
        console.log('[Lottery] Round already created by another process (duplicate key)');
        return new Response(JSON.stringify({ 
          success: true, 
          message: 'Round already exists',
          round: newRoundNumber
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }
      
      if (insertError) throw insertError;

      console.log(`[Lottery] Created new round: ${newRoundNumber}`);
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Created new round',
        round: newRoundNumber
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log(`[Lottery] Processing round: ${activeRound.round_number}`);

    // ============= STEP 2: GET ENTRIES =============
    const { data: entries, error: entriesError } = await supabaseClient
      .from('lottery_entries')
      .select('user_id, ticket_count')
      .eq('round_id', activeRound.id);

    if (entriesError) {
      console.error('[Lottery] Error fetching entries:', entriesError);
      throw entriesError;
    }

    const potAmount = parseFloat(String(activeRound.pot_amount || 0));
    const totalTicketCount = entries?.reduce((sum, e) => sum + e.ticket_count, 0) || 0;

    let result: any = {
      round: activeRound.round_number,
      totalTickets: totalTicketCount,
      potAmount: potAmount,
    };

    // ============= STEP 3: PROCESS ROUND =============
    if (!entries || entries.length === 0) {
      // No tickets sold - carry over pot to next round
      console.log('[Lottery] No tickets sold, carrying over pot...');
      
      await supabaseClient
        .from('lottery_rounds')
        .update({ 
          status: 'finished',
          total_tickets: 0,
        })
        .eq('id', activeRound.id);

      // Start new round with carried over pot
      const newRoundNumber = activeRound.round_number + 1;
      const { error: insertError } = await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: newRoundNumber,
          pot_amount: potAmount, // Carry over when no tickets were sold
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'active',
          prize_claimed: false,
          prize_amount: 0,
        });

      // Handle race condition
      if (insertError?.code === '23505') {
        console.log('[Lottery] New round already created by another process');
      } else if (insertError) {
        throw insertError;
      }

      result.message = 'No tickets sold, pot carried over';
      result.newRound = newRoundNumber;
      result.carryOverPot = potAmount;
    } else {
      // Build user ticket counts from aggregated entries
      const userTicketCounts: Record<string, number> = {};
      
      entries.forEach((entry: LotteryEntry) => {
        userTicketCounts[entry.user_id] = entry.ticket_count;
      });

      const uniqueUsers = Object.keys(userTicketCounts).length;

      console.log(`[Lottery] Round ${activeRound.round_number}: ${uniqueUsers} users, ${totalTicketCount} tickets, pot: $${potAmount}`);

      // Calculate tiered payouts
      const { winners, adminProfit, appFee } = calculatePayouts(potAmount, uniqueUsers, userTicketCounts);

      // Award prizes to all winners
      for (const winner of winners) {
        console.log(`[Lottery] Awarding ${winner.rank} prize: $${winner.prize.toFixed(2)} to ${winner.userId.slice(0, 8)}...`);
        
        await supabaseClient
          .from('user_rewards')
          .insert({
            user_id: winner.userId,
            amount: winner.prize,
            reward_type: `lottery_${winner.rank.toLowerCase().replace(' ', '_')}`,
            claimed: false,
            expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() // 7 days to claim
          });
      }

      // Main winner for display purposes
      const mainWinner = winners.find(w => w.rank === '1st') || winners[0];
      const winnerChance = mainWinner 
        ? ((mainWinner.ticketCount / totalTicketCount) * 100).toFixed(1)
        : '0';

      // Finalize Round
      await supabaseClient
        .from('lottery_rounds')
        .update({ 
          status: 'finished',
          winner_id: mainWinner?.userId || null,
          winner_ticket_number: mainWinner?.ticketCount || 0,
          total_tickets: totalTicketCount,
          prize_amount: mainWinner?.prize || 0,
          prize_claimed: true
        })
        .eq('id', activeRound.id);

      // Cleanup entries for this round
      await supabaseClient
        .from('lottery_entries')
        .delete()
        .eq('round_id', activeRound.id);

      console.log(`[Lottery] Cleaned up ${entries.length} entries (${totalTicketCount} total tickets)`);

      // Start new round with $0 pot (prizes were distributed)
      const newRoundNumber = activeRound.round_number + 1;
      const { error: insertError } = await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: newRoundNumber,
          pot_amount: 0, // CRITICAL: Fresh round starts at $0
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'active',
          prize_claimed: false,
          prize_amount: 0,
        });

      // Handle race condition
      if (insertError?.code === '23505') {
        console.log('[Lottery] New round already created by another process');
      } else if (insertError) {
        throw insertError;
      }

      result.message = winners.length > 1 ? `${winners.length} winners selected!` : 'Winner selected!';
      result.winnerId = mainWinner?.userId;
      result.winnerTickets = mainWinner?.ticketCount;
      result.winnerChance = winnerChance + '%';
      result.winnerPrize = mainWinner?.prize;
      result.totalWinners = winners.length;
      result.winners = winners.map(w => ({
        rank: w.rank,
        prize: w.prize,
        userId: w.userId.slice(0, 8) + '...'
      }));
      result.adminProfit = adminProfit;
      result.appFee = appFee;
      result.newRound = newRoundNumber;
      result.payoutTier = uniqueUsers >= 100 ? 'large' : uniqueUsers >= 10 ? 'medium' : uniqueUsers >= 5 ? 'small' : uniqueUsers >= 2 ? 'micro' : 'single';
    }

    console.log('[Lottery] Draw completed:', result);

    return new Response(JSON.stringify({ success: true, ...result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[Lottery] Draw error:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
