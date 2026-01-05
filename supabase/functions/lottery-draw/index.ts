import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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

      // No active round, create one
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
          status: 'active'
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

    // Step 2: Get all tickets for this round and count per user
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
      
      // Mark current round as finished (no winner)
      await supabaseClient
        .from('lottery_rounds')
        .update({ status: 'finished' })
        .eq('id', activeRound.id);

      // Step 5: Start New Round with carried over pot
      const { data: newRound, error: newRoundError } = await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: activeRound.round_number + 1,
          pot_amount: potAmount, // Carry over
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'active'
        })
        .select()
        .single();

      if (newRoundError) throw newRoundError;

      result.message = 'No tickets sold, pot carried over';
      result.newRound = newRound.round_number;
      result.carryOverPot = potAmount;
    } else {
      // Step 2: Select Winner using Weighted Random Algorithm
      // Count tickets per user for weighted selection
      const userTicketCounts: Record<string, { count: number; tickets: string[] }> = {};
      
      tickets.forEach(ticket => {
        if (!userTicketCounts[ticket.user_id]) {
          userTicketCounts[ticket.user_id] = { count: 0, tickets: [] };
        }
        userTicketCounts[ticket.user_id].count++;
        userTicketCounts[ticket.user_id].tickets.push(ticket.id);
      });

      console.log('User ticket distribution:', Object.entries(userTicketCounts).map(([id, data]) => ({ user: id.slice(0, 8), tickets: data.count })));

      // Weighted random selection - more tickets = higher chance
      const totalTicketCount = tickets.length;
      const randomTicketIndex = Math.floor(Math.random() * totalTicketCount);
      
      // Find which user owns the random ticket
      let currentIndex = 0;
      let winnerId = '';
      let winnerTicketCount = 0;
      
      for (const [userId, data] of Object.entries(userTicketCounts)) {
        if (randomTicketIndex < currentIndex + data.count) {
          winnerId = userId;
          winnerTicketCount = data.count;
          break;
        }
        currentIndex += data.count;
      }

      // Winner gets 90% of pot
      const winnerPrize = potAmount * 0.9;
      const winnerChance = ((winnerTicketCount / totalTicketCount) * 100).toFixed(1);
      
      console.log(`Winner selected: ${winnerId.slice(0, 8)}... with ${winnerTicketCount} tickets (${winnerChance}% chance), Prize: $${winnerPrize}`);

      // Update winner's balance
      const { data: winnerProfile } = await supabaseClient
        .from('profiles')
        .select('balance')
        .eq('id', winnerId)
        .single();

      if (winnerProfile) {
        await supabaseClient
          .from('profiles')
          .update({ 
            balance: parseFloat(String(winnerProfile.balance || 0)) + winnerPrize 
          })
          .eq('id', winnerId);
      }

      // Step 3: Finalize Round - Record winner_id and mark status as 'finished'
      await supabaseClient
        .from('lottery_rounds')
        .update({ 
          status: 'finished',
          winner_id: winnerId,
          winner_ticket_number: winnerTicketCount,
          total_tickets: totalTicketCount
        })
        .eq('id', activeRound.id);

      // Step 4: Auto-Cleanup - Delete all rows from lottery_tickets for this round
      await supabaseClient
        .from('lottery_tickets')
        .delete()
        .eq('round_id', activeRound.id);

      console.log(`Cleaned up ${totalTicketCount} tickets from round ${activeRound.round_number}`);

      // Step 5: Start New Round
      await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: activeRound.round_number + 1,
          pot_amount: 0,
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'active'
        });

      result.message = 'Winner selected!';
      result.winnerId = winnerId;
      result.winnerTickets = winnerTicketCount;
      result.winnerChance = winnerChance + '%';
      result.winnerPrize = winnerPrize;
      result.newRound = activeRound.round_number + 1;
      result.ticketsCleanedUp = totalTicketCount;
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
