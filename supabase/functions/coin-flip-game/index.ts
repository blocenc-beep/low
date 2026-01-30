import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface GameRequest {
  action: 'join' | 'leave' | 'get_status' | 'change_side';
  side?: 'heads' | 'tails';
  game_id?: string;
}

const ENTRY_FEE = 5;
const MAX_PLAYERS = 3;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Get user from auth header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = authHeader.replace('Bearer ', '');
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body: GameRequest = await req.json();
    const { action, side } = body;

    console.log(`[CoinFlip] Action: ${action}, User: ${user.id}, Side: ${side}`);

    if (action === 'get_status') {
      // First priority: Return the game user is ACTIVELY in
      const { data: pendingEntry } = await supabase
        .from('coin_flip_entries')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      let game: any = null;
      let userEntry: any = null;

      if (pendingEntry?.game_id) {
        userEntry = pendingEntry;
        const { data: userGame } = await supabase
          .from('coin_flip_games')
          .select('*')
          .eq('id', pendingEntry.game_id)
          .maybeSingle();
        game = userGame;
      }

      // Fallback: Show latest WAITING game if user isn't in a game
      // (Don't show playing/completed games to users not in them)
      if (!game) {
        const { data: waitingGame } = await supabase
          .from('coin_flip_games')
          .select('*')
          .eq('status', 'waiting')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        game = waitingGame;

        if (game) {
          const { data: entry } = await supabase
            .from('coin_flip_entries')
            .select('*')
            .eq('game_id', game.id)
            .eq('user_id', user.id)
            .eq('status', 'pending')
            .maybeSingle();
          userEntry = entry;
        }
      }

      // Get player count for this game
      let playerCount = 0;
      if (game) {
        const { count } = await supabase
          .from('coin_flip_entries')
          .select('*', { count: 'exact', head: true })
          .eq('game_id', game.id)
          .eq('status', 'pending');
        playerCount = count || 0;
      }

      // Handle expired matching deadline - refund all players
      if (game && game.status === 'waiting' && game.matching_deadline) {
        const deadline = new Date(game.matching_deadline).getTime();
        const now = Date.now();
        if (now > deadline && playerCount < MAX_PLAYERS) {
          console.log(`[CoinFlip] Game ${game.id} expired, refunding players`);

          const { data: entries } = await supabase
            .from('coin_flip_entries')
            .select('*')
            .eq('game_id', game.id)
            .eq('status', 'pending');

          for (const entry of entries || []) {
            const { data: profile } = await supabase
              .from('profiles')
              .select('balance')
              .eq('id', entry.user_id)
              .single();

            await supabase
              .from('profiles')
              .update({ balance: (profile?.balance || 0) + entry.entry_fee })
              .eq('id', entry.user_id);

            await supabase
              .from('coin_flip_entries')
              .update({ status: 'cancelled' })
              .eq('id', entry.id);
          }

          await supabase
            .from('coin_flip_games')
            .update({ status: 'cancelled' })
            .eq('id', game.id);

          return new Response(
            JSON.stringify({
              success: true,
              game: null,
              userEntry: null,
              playerCount: 0,
              cancelled: true,
              message: 'Game cancelled - not enough players. Refund issued.',
            }),
            {
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            }
          );
        }
      }

      return new Response(
        JSON.stringify({
          success: true,
          game,
          userEntry,
          playerCount,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    if (action === 'change_side') {
      if (!side) {
        return new Response(JSON.stringify({ error: 'Side is required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Find user's active entry
      const { data: entry } = await supabase
        .from('coin_flip_entries')
        .select('*, coin_flip_games(*)')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .single();

      if (!entry || !entry.coin_flip_games) {
        return new Response(JSON.stringify({ error: 'No active game found' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const game = entry.coin_flip_games;
      const oldSide = entry.side;

      // Can change side during both waiting AND playing phase
      if (game.status !== 'waiting' && game.status !== 'playing') {
        return new Response(JSON.stringify({ error: 'Cannot change side now' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Update entry side
      await supabase
        .from('coin_flip_entries')
        .update({ side })
        .eq('id', entry.id);

      // Update game arrays
      let headsPlayers = [...(game.heads_players || [])];
      let tailsPlayers = [...(game.tails_players || [])];

      // Remove from old side
      if (oldSide === 'heads') {
        headsPlayers = headsPlayers.filter((id: string) => id !== user.id);
      } else {
        tailsPlayers = tailsPlayers.filter((id: string) => id !== user.id);
      }

      // Add to new side
      if (side === 'heads') {
        headsPlayers.push(user.id);
      } else {
        tailsPlayers.push(user.id);
      }

      await supabase
        .from('coin_flip_games')
        .update({
          heads_players: headsPlayers,
          tails_players: tailsPlayers,
        })
        .eq('id', game.id);

      console.log(`[CoinFlip] Player ${user.id} changed side from ${oldSide} to ${side}`);

      return new Response(JSON.stringify({
        success: true,
        message: `Changed to ${side}`,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'join') {
      if (!side) {
        return new Response(JSON.stringify({ error: 'Side is required' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check user balance
      const { data: profile } = await supabase
        .from('profiles')
        .select('balance')
        .eq('id', user.id)
        .single();

      if (!profile || (profile.balance || 0) < ENTRY_FEE) {
        return new Response(JSON.stringify({ error: 'Insufficient balance' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Check if user already in another pending game
      const { data: existingEntry } = await supabase
        .from('coin_flip_entries')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .single();

      if (existingEntry) {
        return new Response(JSON.stringify({ error: 'Already in a game' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // MULTI-ROOM LOGIC: Find or create a waiting game with less than MAX_PLAYERS
      let activeGame: any = null;

      // Find ALL waiting games and get one with available slots
      const { data: waitingGames } = await supabase
        .from('coin_flip_games')
        .select('*')
        .eq('status', 'waiting')
        .order('created_at', { ascending: true }); // Oldest first (fill older rooms)

      for (const game of waitingGames || []) {
        // Check if deadline passed
        if (game.matching_deadline) {
          const deadline = new Date(game.matching_deadline).getTime();
          if (Date.now() > deadline) {
            continue; // Skip expired games
          }
        }

        // Count current players in this game
        const { count } = await supabase
          .from('coin_flip_entries')
          .select('*', { count: 'exact', head: true })
          .eq('game_id', game.id)
          .eq('status', 'pending');

        if ((count || 0) < MAX_PLAYERS) {
          activeGame = game;
          console.log(`[CoinFlip] Found existing room ${game.id} with ${count}/${MAX_PLAYERS} players`);
          break;
        }
      }

      // No available room found - create new one
      if (!activeGame) {
        const matchingDeadline = new Date(Date.now() + 60 * 1000).toISOString();
        const { data: newGame, error: createError } = await supabase
          .from('coin_flip_games')
          .insert({
            status: 'waiting',
            entry_fee: ENTRY_FEE,
            total_pot: 0,
            matching_deadline: matchingDeadline,
            heads_players: [],
            tails_players: [],
          })
          .select()
          .single();

        if (createError) {
          console.error('[CoinFlip] Create game error:', createError);
          return new Response(JSON.stringify({ error: 'Failed to create game' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        activeGame = newGame;
        console.log(`[CoinFlip] Created new room ${newGame.id}`);
      }

      // Deduct entry fee from user
      const { error: balanceError } = await supabase
        .from('profiles')
        .update({ balance: (profile.balance || 0) - ENTRY_FEE })
        .eq('id', user.id);

      if (balanceError) {
        console.error('[CoinFlip] Balance deduct error:', balanceError);
        return new Response(JSON.stringify({ error: 'Failed to deduct balance' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Create entry
      const { error: entryError } = await supabase
        .from('coin_flip_entries')
        .insert({
          game_id: activeGame.id,
          user_id: user.id,
          side,
          entry_fee: ENTRY_FEE,
          status: 'pending',
        });

      if (entryError) {
        // Refund on failure
        await supabase
          .from('profiles')
          .update({ balance: profile.balance })
          .eq('id', user.id);
        console.error('[CoinFlip] Entry error:', entryError);
        return new Response(JSON.stringify({ error: 'Failed to join game' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Update game pot and player arrays
      const headsPlayers = side === 'heads' 
        ? [...(activeGame.heads_players || []), user.id]
        : activeGame.heads_players || [];
      const tailsPlayers = side === 'tails'
        ? [...(activeGame.tails_players || []), user.id]
        : activeGame.tails_players || [];

      await supabase
        .from('coin_flip_games')
        .update({
          total_pot: (activeGame.total_pot || 0) + ENTRY_FEE,
          heads_players: headsPlayers,
          tails_players: tailsPlayers,
        })
        .eq('id', activeGame.id);

      // Get updated player count
      const { count: playerCount } = await supabase
        .from('coin_flip_entries')
        .select('*', { count: 'exact', head: true })
        .eq('game_id', activeGame.id)
        .eq('status', 'pending');

      console.log(`[CoinFlip] Player ${user.id} joined room ${activeGame.id} on ${side}. Total players: ${playerCount}/${MAX_PLAYERS}`);

      // Check if we have MAX_PLAYERS - start the game!
      if (playerCount === MAX_PLAYERS) {
        console.log(`[CoinFlip] Room ${activeGame.id} is FULL! Starting 30s selection phase...`);
        
        // Update game to playing status with 30 second deadline
        const gameDeadline = new Date(Date.now() + 30 * 1000).toISOString();
        await supabase
          .from('coin_flip_games')
          .update({
            status: 'playing',
            game_deadline: gameDeadline,
          })
          .eq('id', activeGame.id);

        // Trigger result calculation after delay
        // @ts-ignore - EdgeRuntime is available in Supabase Edge Functions
        const runtime = (globalThis as any).EdgeRuntime;
        if (runtime?.waitUntil) {
          runtime.waitUntil(calculateResult(supabase, activeGame.id));
        } else {
          calculateResult(supabase, activeGame.id);
        }
      }

      // Fetch updated game to return with response
      const { data: updatedGame } = await supabase
        .from('coin_flip_games')
        .select('*')
        .eq('id', activeGame.id)
        .single();

      return new Response(JSON.stringify({
        success: true,
        game_id: activeGame.id,
        game: updatedGame || activeGame,
        playerCount,
        message: playerCount === MAX_PLAYERS ? 'Game starting! 30 seconds to confirm your side!' : `Waiting for players (${playerCount}/${MAX_PLAYERS})...`,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'leave') {
      // Find user's active entry
      const { data: entry } = await supabase
        .from('coin_flip_entries')
        .select('*, coin_flip_games(*)')
        .eq('user_id', user.id)
        .eq('status', 'pending')
        .single();

      if (!entry || !entry.coin_flip_games) {
        return new Response(JSON.stringify({ error: 'No active game found' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const game = entry.coin_flip_games;

      // Can only leave if game is still waiting (not playing)
      if (game.status !== 'waiting') {
        return new Response(JSON.stringify({ error: 'Cannot leave game in progress' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // Refund user
      const { data: profile } = await supabase
        .from('profiles')
        .select('balance')
        .eq('id', user.id)
        .single();

      await supabase
        .from('profiles')
        .update({ balance: (profile?.balance || 0) + entry.entry_fee })
        .eq('id', user.id);

      // Update entry status to cancelled (don't delete)
      await supabase
        .from('coin_flip_entries')
        .update({ status: 'cancelled' })
        .eq('id', entry.id);

      // Update game
      const headsPlayers = (game.heads_players || []).filter((id: string) => id !== user.id);
      const tailsPlayers = (game.tails_players || []).filter((id: string) => id !== user.id);

      await supabase
        .from('coin_flip_games')
        .update({
          total_pot: Math.max(0, (game.total_pot || 0) - entry.entry_fee),
          heads_players: headsPlayers,
          tails_players: tailsPlayers,
        })
        .eq('id', game.id);

      // Get remaining player count
      const { count: remainingPlayers } = await supabase
        .from('coin_flip_entries')
        .select('*', { count: 'exact', head: true })
        .eq('game_id', game.id)
        .eq('status', 'pending');

      console.log(`[CoinFlip] Player ${user.id} left room ${game.id}. Remaining: ${remainingPlayers}/${MAX_PLAYERS}`);

      // If room becomes empty, cancel it
      if (remainingPlayers === 0) {
        await supabase
          .from('coin_flip_games')
          .update({ status: 'cancelled' })
          .eq('id', game.id);
        console.log(`[CoinFlip] Room ${game.id} is now empty, cancelled.`);
      }

      return new Response(JSON.stringify({
        success: true,
        message: 'Left game, balance refunded',
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('[CoinFlip] Error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

// Background task to calculate result after 30 seconds
async function calculateResult(supabase: any, gameId: string) {
  // Wait 30 seconds for selection phase
  await new Promise(resolve => setTimeout(resolve, 30000));

  console.log(`[CoinFlip] Calculating result for room ${gameId}`);

  // Get fresh game data
  const { data: game } = await supabase
    .from('coin_flip_games')
    .select('*')
    .eq('id', gameId)
    .single();

  if (!game || game.status !== 'playing') {
    console.log(`[CoinFlip] Room ${gameId} no longer in playing state`);
    return;
  }

  const headsPlayers = game.heads_players || [];
  const tailsPlayers = game.tails_players || [];

  // Get fresh entries
  const { data: entries } = await supabase
    .from('coin_flip_entries')
    .select('*')
    .eq('game_id', gameId)
    .eq('status', 'pending');

  // Safety check: assign random side if no side selected
  for (const entry of entries || []) {
    if (!entry.side) {
      const randomSide = Math.random() < 0.5 ? 'heads' : 'tails';
      await supabase
        .from('coin_flip_entries')
        .update({ side: randomSide })
        .eq('id', entry.id);
      
      if (randomSide === 'heads') {
        headsPlayers.push(entry.user_id);
      } else {
        tailsPlayers.push(entry.user_id);
      }
    }
  }

  console.log(`[CoinFlip] Room ${gameId} - Heads: ${headsPlayers.length}, Tails: ${tailsPlayers.length}`);

  // Special case: If ALL players on same side (3-0 split)
  if (headsPlayers.length === MAX_PLAYERS || tailsPlayers.length === MAX_PLAYERS) {
    console.log(`[CoinFlip] All players on same side! Exchange keeps the pot.`);
    
    // All lose - exchange keeps pot
    for (const entry of entries || []) {
      await supabase
        .from('coin_flip_entries')
        .update({ status: 'lost', payout: 0 })
        .eq('id', entry.id);
    }

    await supabase
      .from('coin_flip_games')
      .update({
        status: 'completed',
        winner_side: 'exchange',
        winner_ids: [],
        loser_ids: [...headsPlayers, ...tailsPlayers],
        completed_at: new Date().toISOString(),
      })
      .eq('id', gameId);

    return;
  }

  // Normal case: 2-1 split - flip the coin!
  const winnerSide = Math.random() < 0.5 ? 'heads' : 'tails';
  
  let winnerIds: string[] = [];
  let loserIds: string[] = [];

  if (winnerSide === 'heads') {
    winnerIds = headsPlayers;
    loserIds = tailsPlayers;
  } else {
    winnerIds = tailsPlayers;
    loserIds = headsPlayers;
  }

  console.log(`[CoinFlip] Room ${gameId} Winner side: ${winnerSide}, Winners: ${winnerIds.length}, Losers: ${loserIds.length}`);

  // Calculate payouts
  // Total pot is $15 (3 players x $5)
  // Exchange fee is $1
  // Remaining $14 split based on winners
  const EXCHANGE_FEE = 1;
  const remainingPot = game.total_pot - EXCHANGE_FEE;
  const payoutPerWinner = winnerIds.length > 0 ? remainingPot / winnerIds.length : 0;

  // Update winner entries and balances
  for (const winnerId of winnerIds) {
    await supabase
      .from('coin_flip_entries')
      .update({ status: 'won', payout: payoutPerWinner })
      .eq('game_id', gameId)
      .eq('user_id', winnerId);

    const { data: profile } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', winnerId)
      .single();

    await supabase
      .from('profiles')
      .update({ balance: (profile?.balance || 0) + payoutPerWinner })
      .eq('id', winnerId);

    console.log(`[CoinFlip] Winner ${winnerId} receives $${payoutPerWinner.toFixed(2)}`);
  }

  // Update loser entries
  for (const loserId of loserIds) {
    await supabase
      .from('coin_flip_entries')
      .update({ status: 'lost', payout: 0 })
      .eq('game_id', gameId)
      .eq('user_id', loserId);

    console.log(`[CoinFlip] Loser ${loserId} lost $${game.entry_fee}`);
  }

  // Update game as completed
  await supabase
    .from('coin_flip_games')
    .update({
      status: 'completed',
      winner_side: winnerSide,
      winner_ids: winnerIds,
      loser_ids: loserIds,
      completed_at: new Date().toISOString(),
    })
    .eq('id', gameId);

  console.log(`[CoinFlip] Room ${gameId} completed! Winner: ${winnerSide}`);
}
