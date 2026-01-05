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
    
    // Get current active round that has ended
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
        .select('round_number')
        .order('round_number', { ascending: false })
        .limit(1)
        .maybeSingle();

      const newRoundNumber = (lastRound?.round_number || 0) + 1;
      
      await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: newRoundNumber,
          pot_amount: 0,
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

    // Get all tickets for this round
    const { data: tickets, error: ticketsError } = await supabaseClient
      .from('lottery_tickets')
      .select('*')
      .eq('round_id', activeRound.id);

    if (ticketsError) {
      console.error('Error fetching tickets:', ticketsError);
      throw ticketsError;
    }

    let result: any = {
      round: activeRound.round_number,
      totalTickets: tickets?.length || 0,
      potAmount: parseFloat(String(activeRound.pot_amount || 0)),
    };

    if (!tickets || tickets.length === 0) {
      // No tickets sold - carry over pot to next round
      console.log('No tickets sold, carrying over pot...');
      
      // Mark current round as completed (no winner)
      await supabaseClient
        .from('lottery_rounds')
        .update({ status: 'completed' })
        .eq('id', activeRound.id);

      // Create new round with carried over pot
      const { data: newRound, error: newRoundError } = await supabaseClient
        .from('lottery_rounds')
        .insert({
          round_number: activeRound.round_number + 1,
          pot_amount: activeRound.pot_amount, // Carry over
          ticket_price: 2,
          end_time: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          status: 'active'
        })
        .select()
        .single();

      if (newRoundError) throw newRoundError;

      result.message = 'No tickets sold, pot carried over';
      result.newRound = newRound.round_number;
      result.carryOverPot = parseFloat(String(activeRound.pot_amount || 0));
    } else {
      // Pick random winner
      const winnerTicket = tickets[Math.floor(Math.random() * tickets.length)];
      const potAmount = parseFloat(String(activeRound.pot_amount || 0));
      
      // Winner gets 90% of pot
      const winnerPrize = potAmount * 0.9;
      
      console.log('Winner selected:', winnerTicket.user_id, 'Prize:', winnerPrize);

      // Update winner's balance
      const { data: winnerProfile } = await supabaseClient
        .from('profiles')
        .select('balance')
        .eq('id', winnerTicket.user_id)
        .single();

      if (winnerProfile) {
        await supabaseClient
          .from('profiles')
          .update({ 
            balance: parseFloat(String(winnerProfile.balance || 0)) + winnerPrize 
          })
          .eq('id', winnerTicket.user_id);
      }

      // Mark round as completed with winner
      await supabaseClient
        .from('lottery_rounds')
        .update({ 
          status: 'completed',
          winner_id: winnerTicket.user_id,
          winner_ticket_number: winnerTicket.ticket_number
        })
        .eq('id', activeRound.id);

      // Create new round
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
      result.winnerId = winnerTicket.user_id;
      result.winnerPrize = winnerPrize;
      result.newRound = activeRound.round_number + 1;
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