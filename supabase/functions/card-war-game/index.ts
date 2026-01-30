import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Card deck: 1-52, where higher number = stronger card
const CARD_NAMES = [
  // Hearts (1-13)
  "2♥", "3♥", "4♥", "5♥", "6♥", "7♥", "8♥", "9♥", "10♥", "J♥", "Q♥", "K♥", "A♥",
  // Diamonds (14-26)
  "2♦", "3♦", "4♦", "5♦", "6♦", "7♦", "8♦", "9♦", "10♦", "J♦", "Q♦", "K♦", "A♦",
  // Clubs (27-39)
  "2♣", "3♣", "4♣", "5♣", "6♣", "7♣", "8♣", "9♣", "10♣", "J♣", "Q♣", "K♣", "A♣",
  // Spades (40-52)
  "2♠", "3♠", "4♠", "5♠", "6♠", "7♠", "8♠", "9♠", "10♠", "J♠", "Q♠", "K♠", "A♠",
];

const ENTRY_FEE = 5;
const PLATFORM_FEE = 0.05; // 5% platform fee
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 4;
const MATCHING_TIMEOUT_SECONDS = 60;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get user from auth header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: userError } = await supabase.auth.getUser(token);
    
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userId = user.id;
    const body = await req.json();
    const action = body.action;

    console.log(`[Card War] Action: ${action}, User: ${userId}`);

    // Handle different actions
    switch (action) {
      case 'get_status': {
        // Get current waiting game
        const { data: waitingGame } = await supabase
          .from('card_war_games')
          .select('*')
          .eq('status', 'waiting')
          .order('created_at', { ascending: true })
          .limit(1)
          .single();

        // Check if user is in any active game
        const { data: userEntry } = await supabase
          .from('card_war_entries')
          .select('*, card_war_games(*)')
          .eq('user_id', userId)
          .in('status', ['joined'])
          .order('created_at', { ascending: false })
          .limit(1)
          .single();

        let playerCount = 0;
        if (waitingGame) {
          const { count } = await supabase
            .from('card_war_entries')
            .select('*', { count: 'exact', head: true })
            .eq('game_id', waitingGame.id)
            .eq('status', 'joined');
          playerCount = count || 0;
        }

        // Get user's game history
        const { data: history } = await supabase
          .from('card_war_entries')
          .select('*, card_war_games(*)')
          .eq('user_id', userId)
          .in('status', ['won', 'lost'])
          .order('created_at', { ascending: false })
          .limit(10);

        return new Response(JSON.stringify({
          game: userEntry?.card_war_games || waitingGame,
          userEntry: userEntry,
          playerCount,
          isJoined: !!userEntry,
          history: history || [],
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'join': {
        // Check user balance
        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .single();

        if (!profile || profile.balance < ENTRY_FEE) {
          return new Response(JSON.stringify({ error: 'Insufficient balance' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Check if already in a game
        const { data: existingEntry } = await supabase
          .from('card_war_entries')
          .select('*')
          .eq('user_id', userId)
          .eq('status', 'joined')
          .limit(1)
          .single();

        if (existingEntry) {
          return new Response(JSON.stringify({ error: 'Already in a game' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // MULTI-ROOM LOGIC: Find the oldest waiting game with available slots
        const { data: waitingGames } = await supabase
          .from('card_war_games')
          .select('*')
          .eq('status', 'waiting')
          .order('created_at', { ascending: true }); // FIFO: Fill oldest rooms first

        let game = null;

        // Find a room with available slots (less than MAX_PLAYERS)
        for (const waitingGame of waitingGames || []) {
          const { count } = await supabase
            .from('card_war_entries')
            .select('*', { count: 'exact', head: true })
            .eq('game_id', waitingGame.id)
            .eq('status', 'joined');

          if ((count || 0) < MAX_PLAYERS) {
            game = waitingGame;
            console.log(`[Card War] Found available room ${waitingGame.id} with ${count} players`);
            break;
          }
        }

        // If no available room, create a new one
        if (!game) {
          const deadline = new Date(Date.now() + MATCHING_TIMEOUT_SECONDS * 1000).toISOString();
          const { data: newGame, error: createError } = await supabase
            .from('card_war_games')
            .insert({
              status: 'waiting',
              entry_fee: ENTRY_FEE,
              total_pot: 0,
              game_deadline: deadline,
              min_players: MIN_PLAYERS,
              max_players: MAX_PLAYERS,
            })
            .select()
            .single();

          if (createError) throw createError;
          game = newGame;
          console.log(`[Card War] Created new room ${game.id}`);
        }

        // Deduct entry fee
        await supabase
          .from('profiles')
          .update({ balance: profile.balance - ENTRY_FEE })
          .eq('id', userId);

        // Add entry
        await supabase
          .from('card_war_entries')
          .insert({
            game_id: game.id,
            user_id: userId,
            status: 'joined',
          });

        // Update pot
        await supabase
          .from('card_war_games')
          .update({ total_pot: game.total_pot + ENTRY_FEE })
          .eq('id', game.id);

        // Check player count - if max reached, start game
        const { count: playerCount } = await supabase
          .from('card_war_entries')
          .select('*', { count: 'exact', head: true })
          .eq('game_id', game.id)
          .eq('status', 'joined');

        if (playerCount && playerCount >= MAX_PLAYERS) {
          // Start the game immediately
          await startGame(supabase, game.id);
        }

        console.log(`[Card War] User ${userId} joined game ${game.id}`);

        return new Response(JSON.stringify({ success: true, game_id: game.id }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'leave': {
        // Find user's current entry
        const { data: entry } = await supabase
          .from('card_war_entries')
          .select('*, card_war_games(*)')
          .eq('user_id', userId)
          .eq('status', 'joined')
          .limit(1)
          .single();

        if (!entry) {
          return new Response(JSON.stringify({ error: 'Not in a game' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Only allow leaving during waiting phase
        if (entry.card_war_games.status !== 'waiting') {
          return new Response(JSON.stringify({ error: 'Game already started' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Refund
        await supabase.rpc('profiles', {});
        const { data: profile } = await supabase
          .from('profiles')
          .select('balance')
          .eq('id', userId)
          .single();

        await supabase
          .from('profiles')
          .update({ balance: (profile?.balance || 0) + ENTRY_FEE })
          .eq('id', userId);

        // Remove entry
        await supabase
          .from('card_war_entries')
          .delete()
          .eq('id', entry.id);

        // Update pot
        await supabase
          .from('card_war_games')
          .update({ total_pot: Math.max(0, entry.card_war_games.total_pot - ENTRY_FEE) })
          .eq('id', entry.game_id);

        console.log(`[Card War] User ${userId} left game ${entry.game_id}`);

        return new Response(JSON.stringify({ success: true, refunded: ENTRY_FEE }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'check_timeout': {
        // Called periodically to check if game should start or timeout
        const { data: waitingGames } = await supabase
          .from('card_war_games')
          .select('*')
          .eq('status', 'waiting');

        for (const game of waitingGames || []) {
          const { count: playerCount } = await supabase
            .from('card_war_entries')
            .select('*', { count: 'exact', head: true })
            .eq('game_id', game.id)
            .eq('status', 'joined');

          const now = new Date();
          const deadline = new Date(game.game_deadline);

          // If timeout reached
          if (now >= deadline) {
            if (playerCount && playerCount >= MIN_PLAYERS) {
              // Start game with current players
              await startGame(supabase, game.id);
            } else {
              // Refund all and cancel
              await cancelGame(supabase, game.id);
            }
          }
        }

        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        return new Response(JSON.stringify({ error: 'Unknown action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
  } catch (error: unknown) {
    console.error('[Card War] Error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function startGame(supabase: any, gameId: string) {
  console.log(`[Card War] Starting game ${gameId}`);

  // Get all entries
  const { data: entries } = await supabase
    .from('card_war_entries')
    .select('*')
    .eq('game_id', gameId)
    .eq('status', 'joined');

  if (!entries || entries.length < MIN_PLAYERS) {
    return cancelGame(supabase, gameId);
  }

  // Assign random cards to each player
  const usedCards = new Set<number>();
  const updatedEntries = [];

  for (const entry of entries) {
    let cardValue: number;
    do {
      cardValue = Math.floor(Math.random() * 52) + 1;
    } while (usedCards.has(cardValue));
    usedCards.add(cardValue);

    const cardDisplay = CARD_NAMES[cardValue - 1];
    updatedEntries.push({
      id: entry.id,
      user_id: entry.user_id,
      card_value: cardValue,
      card_display: cardDisplay,
    });
  }

  // Update entries with cards
  for (const entry of updatedEntries) {
    await supabase
      .from('card_war_entries')
      .update({
        card_value: entry.card_value,
        card_display: entry.card_display,
      })
      .eq('id', entry.id);
  }

  // Find winner (highest card value)
  const winner = updatedEntries.reduce((prev, curr) => 
    (curr.card_value > prev.card_value) ? curr : prev
  );

  // Get game for pot
  const { data: game } = await supabase
    .from('card_war_games')
    .select('*')
    .eq('id', gameId)
    .single();

  const totalPot = game.total_pot;
  const platformCut = totalPot * PLATFORM_FEE;
  const winnerPayout = totalPot - platformCut;

  // Update winner
  await supabase
    .from('card_war_entries')
    .update({ status: 'won', payout: winnerPayout })
    .eq('id', winner.id);

  // Update losers
  const loserIds = updatedEntries.filter(e => e.id !== winner.id).map(e => e.id);
  for (const loserId of loserIds) {
    await supabase
      .from('card_war_entries')
      .update({ status: 'lost', payout: 0 })
      .eq('id', loserId);
  }

  // Pay winner
  const { data: winnerProfile } = await supabase
    .from('profiles')
    .select('balance')
    .eq('id', winner.user_id)
    .single();

  await supabase
    .from('profiles')
    .update({ balance: (winnerProfile?.balance || 0) + winnerPayout })
    .eq('id', winner.user_id);

  // Update game status
  await supabase
    .from('card_war_games')
    .update({
      status: 'completed',
      winner_id: winner.user_id,
      winner_card: winner.card_display,
      completed_at: new Date().toISOString(),
    })
    .eq('id', gameId);

  console.log(`[Card War] Game ${gameId} completed. Winner: ${winner.user_id} with ${winner.card_display}`);
}

async function cancelGame(supabase: any, gameId: string) {
  console.log(`[Card War] Cancelling game ${gameId}`);

  // Get all entries
  const { data: entries } = await supabase
    .from('card_war_entries')
    .select('*')
    .eq('game_id', gameId)
    .eq('status', 'joined');

  // Refund all players
  for (const entry of entries || []) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', entry.user_id)
      .single();

    await supabase
      .from('profiles')
      .update({ balance: (profile?.balance || 0) + ENTRY_FEE })
      .eq('id', entry.user_id);

    await supabase
      .from('card_war_entries')
      .delete()
      .eq('id', entry.id);
  }

  // Delete game
  await supabase
    .from('card_war_games')
    .delete()
    .eq('id', gameId);

  console.log(`[Card War] Game ${gameId} cancelled, all players refunded`);
}
