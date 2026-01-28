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

function calculatePayouts(potAmount: number, uniqueUsers: number, userTicketCounts: Record<string, { count: number; tickets: string[] }>): { winners: Winner[], adminProfit: number, appFee: number } {
  const winners: Winner[] = [];
  let adminProfit = 0;
  let appFee = 0;

  // Get sorted list of users by ticket count (more tickets = higher chance)
  const sortedUsers = Object.entries(userTicketCounts)
    .sort((a, b) => b[1].count - a[1].count);

  const totalTickets = sortedUsers.reduce((sum, [_, data]) => sum + data.count, 0);

  // Weighted random selection function
  const selectRandomWinner = (excludeIds: string[] = []): { userId: string; ticketCount: number } | null => {
    const eligibleUsers = sortedUsers.filter(([id]) => !excludeIds.includes(id));
    if (eligibleUsers.length === 0) return null;

    const eligibleTickets = eligibleUsers.reduce((sum, [_, data]) => sum + data.count, 0);
    const randomIndex = Math.floor(Math.random() * eligibleTickets);
    
    let currentIndex = 0;
    for (const [userId, data] of eligibleUsers) {
      if (randomIndex < currentIndex + data.count) {
        return { userId, ticketCount: data.count };
      }
      currentIndex += data.count;
    }
    return eligibleUsers.length > 0 
      ? { userId: eligibleUsers[0][0], ticketCount: eligibleUsers[0][1].count } 
      : null;
  };

  console.log(`[Lottery] Calculating payouts: ${uniqueUsers} unique users, pot: $${potAmount}`);

  if (uniqueUsers >= 100) {
    // ============= LARGE GROUP (100+ users) =============
    // 20 winners total (20% of participants)
    console.log('[Lottery] Large group payout (100+ users)');

    adminProfit = potAmount * 0.20; // 20% admin profit
    appFee = potAmount * 0.10;      // 10% app maintenance
    const prizePool = potAmount * 0.70; // 70% to winners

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
    // Winner gets 70%, App Fee 10%, Admin Profit 20%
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
    // Winner gets 80%, Admin Profit + Fee 20%
    console.log('[Lottery] Small group payout (5-9 users)');

    adminProfit = potAmount * 0.20; // Combined admin + fee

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
    // Winner gets 85%, Admin 15%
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
    // Refund 90%, Admin keeps 10%
    console.log('[Lottery] Single user - refund mode');

    adminProfit = potAmount * 0.10;
    const userId = sortedUsers[0][0];
    winners.push({
      userId,
      prize: potAmount * 0.90,
      rank: 'Refund',
      ticketCount: sortedUsers[0][1].count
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
    console.log('Starting lottery draw process...');
    
    // Step 0: Close any stale active rounds that have ended but weren't processed
    const { data: staleRounds } = await supabaseClient
      .from('lottery_rounds')
      .select('id, round_number')
      .eq('status', 'active')
      .lte('end_time', new Date().toISOString());

    if (staleRounds && staleRounds.length > 1) {
      console.log(`Found ${staleRounds.length} stale rounds, keeping newest only`);
      const sortedStale = staleRounds.sort((a, b) => b.round_number - a.round_number);
      for (let i = 1; i < sortedStale.length; i++) {
        await supabaseClient
          .from('lottery_rounds')
          .update({ status: 'finished' })
          .eq('id', sortedStale[i].id);
      }
    }

    // Ensure only ONE active round exists at a time
    const { data: allActiveRounds } = await supabaseClient
      .from('lottery_rounds')
      .select('id, round_number')
      .eq('status', 'active')
      .order('round_number', { ascending: false });

    if (allActiveRounds && allActiveRounds.length > 1) {
      console.log(`Multiple active rounds detected (${allActiveRounds.length}), fixing...`);
      for (let i = 1; i < allActiveRounds.length; i++) {
        await supabaseClient
          .from('lottery_rounds')
          .update({ status: 'finished' })
          .eq('id', allActiveRounds[i].id);
      }
    }
    
    // Step 1: Identify Active Round that has ended
    const { data: activeRound, error: roundError } = await supabaseClient
      .from('lottery_rounds')
      .select('*')
      .eq('status', 'active')
      .lte('end_time', new Date().toISOString())
      .order('round_number', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (roundError) {
      console.error('Error fetching active round:', roundError);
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
        console.log('Round still active, not yet time to draw');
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
        .select('round_number, pot_amount')
        .order('round_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      const newRoundNumber = (lastRound?.round_number || 0) + 1;
      const carryOverPot = lastRound?.pot_amount || 0;
      
      await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: newRoundNumber,
          pot_amount: carryOverPot,
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(), // 1 hour
          status: 'active',
          prize_claimed: false,
          prize_amount: 0,
        });

      console.log('Created new round:', newRoundNumber);
      return new Response(JSON.stringify({ 
        success: true, 
        message: 'Created new round',
        round: newRoundNumber
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('Processing round:', activeRound.round_number);

    // Step 2: Get all tickets for this round
    const { data: tickets, error: ticketsError } = await supabaseClient
      .from('lottery_tickets')
      .select('user_id, id')
      .eq('round_id', activeRound.id);

    if (ticketsError) {
      console.error('Error fetching tickets:', ticketsError);
      throw ticketsError;
    }

    const potAmount = parseFloat(String(activeRound.pot_amount || 0));

    let result: any = {
      round: activeRound.round_number,
      totalTickets: tickets?.length || 0,
      potAmount: potAmount,
    };

    if (!tickets || tickets.length === 0) {
      // No tickets sold - carry over pot to next round
      console.log('No tickets sold, carrying over pot...');
      
      await supabaseClient
        .from('lottery_rounds')
        .update({ 
          status: 'finished',
          total_tickets: 0,
        })
        .eq('id', activeRound.id);

      // Start New Round with carried over pot
      await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: activeRound.round_number + 1,
          pot_amount: potAmount,
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'active',
          prize_claimed: false,
          prize_amount: 0,
        });

      result.message = 'No tickets sold, pot carried over';
      result.newRound = activeRound.round_number + 1;
      result.carryOverPot = potAmount;
    } else {
      // Build user ticket counts
      const userTicketCounts: Record<string, { count: number; tickets: string[] }> = {};
      
      tickets.forEach(ticket => {
        if (!userTicketCounts[ticket.user_id]) {
          userTicketCounts[ticket.user_id] = { count: 0, tickets: [] };
        }
        userTicketCounts[ticket.user_id].count++;
        userTicketCounts[ticket.user_id].tickets.push(ticket.id);
      });

      const uniqueUsers = Object.keys(userTicketCounts).length;
      const totalTicketCount = tickets.length;

      console.log(`[Lottery] Round ${activeRound.round_number}: ${uniqueUsers} users, ${totalTicketCount} tickets, pot: $${potAmount}`);

      // Calculate tiered payouts
      const { winners, adminProfit, appFee } = calculatePayouts(potAmount, uniqueUsers, userTicketCounts);

      // Award prizes to all winners
      for (const winner of winners) {
        console.log(`[Lottery] Awarding ${winner.rank} prize: $${winner.prize.toFixed(2)} to ${winner.userId.slice(0, 8)}...`);
        
        // Create reward entry for winner to claim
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
          prize_claimed: true // Prizes are now in user_rewards, so mark as "distributed"
        })
        .eq('id', activeRound.id);

      // Auto-Cleanup tickets
      await supabaseClient
        .from('lottery_tickets')
        .delete()
        .eq('round_id', activeRound.id);

      console.log(`[Lottery] Cleaned up ${totalTicketCount} tickets`);

      // Start New Round
      await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: activeRound.round_number + 1,
          pot_amount: 0,
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'active',
          prize_claimed: false,
          prize_amount: 0,
        });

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
      result.newRound = activeRound.round_number + 1;
      result.payoutTier = uniqueUsers >= 100 ? 'large' : uniqueUsers >= 10 ? 'medium' : uniqueUsers >= 5 ? 'small' : uniqueUsers >= 2 ? 'micro' : 'single';
    }

    console.log('Lottery draw completed:', result);

    return new Response(JSON.stringify({ success: true, ...result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Lottery draw error:', error);
    return new Response(JSON.stringify({ 
      error: error instanceof Error ? error.message : 'Unknown error' 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
