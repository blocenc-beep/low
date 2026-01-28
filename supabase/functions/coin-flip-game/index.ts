import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface GameRequest {
  action: 'join' | 'leave' | 'get_status';
  side?: 'heads' | 'tails';
  game_id?: string;
}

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
      // Get current active game
      const { data: activeGame } = await supabase
        .from('coin_flip_games')
        .select('*')
        .in('status', ['waiting', 'matching', 'playing'])
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      // Get user's entry if exists
      let userEntry = null;
      if (activeGame) {
        const { data: entry } = await supabase
          .from('coin_flip_entries')
          .select('*')
          .eq('game_id', activeGame.id)
          .eq('user_id', user.id)
          .single();
        userEntry = entry;
      }

      // Get player count
      let playerCount = 0;
      if (activeGame) {
        const { count } = await supabase
          .from('coin_flip_entries')
          .select('*', { count: 'exact', head: true })
          .eq('game_id', activeGame.id);
        playerCount = count || 0;
      }

      return new Response(JSON.stringify({
        success: true,
        game: activeGame,
        userEntry,
        playerCount,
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

      const ENTRY_FEE = 5;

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

      // Find or create active game
      let { data: activeGame } = await supabase
        .from('coin_flip_games')
        .select('*')
        .eq('status', 'waiting')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (!activeGame) {
        // Create new game with 60 second matching deadline
        const matchingDeadline = new Date(Date.now() + 60 * 1000).toISOString();
        const { data: newGame, error: createError } = await supabase
          .from('coin_flip_games')
          .insert({
            status: 'waiting',
            entry_fee: ENTRY_FEE,
            total_pot: 0,
            matching_deadline: matchingDeadline,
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
      }

      // Check if user already joined
      const { data: existingEntry } = await supabase
        .from('coin_flip_entries')
        .select('*')
        .eq('game_id', activeGame.id)
        .eq('user_id', user.id)
        .single();

      if (existingEntry) {
        return new Response(JSON.stringify({ error: 'Already joined this game' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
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
        .eq('game_id', activeGame.id);

      console.log(`[CoinFlip] Player ${user.id} joined on ${side}. Total players: ${playerCount}`);

      // Check if we have 3 players - start the game!
      if (playerCount === 3) {
      console.log('[CoinFlip] 3 players joined! Starting game...');
        
        // Update game to playing status with 30 second deadline
        const gameDeadline = new Date(Date.now() + 30 * 1000).toISOString();
        await supabase
          .from('coin_flip_games')
          .update({
            status: 'playing',
            game_deadline: gameDeadline,
          })
          .eq('id', activeGame.id);

        // Trigger result calculation after delay (use background task)
        // @ts-ignore - EdgeRuntime is available in Supabase Edge Functions
        (globalThis as any).EdgeRuntime?.waitUntil?.(calculateResult(supabase, activeGame.id)) 
          || calculateResult(supabase, activeGame.id);
      }

      return new Response(JSON.stringify({
        success: true,
        game_id: activeGame.id,
        playerCount,
        message: playerCount === 3 ? 'Game starting!' : 'Waiting for players...',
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

      // Can only leave if game is still waiting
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

      // Remove entry
      await supabase
        .from('coin_flip_entries')
        .delete()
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

      console.log(`[CoinFlip] Player ${user.id} left game ${game.id}`);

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

// Background task to calculate result
async function calculateResult(supabase: any, gameId: string) {
  // Wait 30 seconds for the game countdown
  await new Promise(resolve => setTimeout(resolve, 30000));

  console.log(`[CoinFlip] Calculating result for game ${gameId}`);

  // Get fresh game data
  const { data: game } = await supabase
    .from('coin_flip_games')
    .select('*')
    .eq('id', gameId)
    .single();

  if (!game || game.status !== 'playing') {
    console.log(`[CoinFlip] Game ${gameId} no longer in playing state`);
    return;
  }

  const headsPlayers = game.heads_players || [];
  const tailsPlayers = game.tails_players || [];

  // Determine winner (coin flip!)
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

  console.log(`[CoinFlip] Winner side: ${winnerSide}, Winners: ${winnerIds.length}, Losers: ${loserIds.length}`);

  // Calculate payouts
  // Total pot is $15 (3 players x $5)
  // Exchange fee is $1
  // Remaining $14 split based on sides
  const EXCHANGE_FEE = 1;
  const remainingPot = game.total_pot - EXCHANGE_FEE;
  
  // If 2 winners vs 1 loser: each winner gets $7 ($2 profit each)
  // If 1 winner vs 2 losers: winner gets $14 ($9 profit)
  const payoutPerWinner = winnerIds.length > 0 ? remainingPot / winnerIds.length : 0;

  // Update winner entries and balances
  for (const winnerId of winnerIds) {
    // Update entry status
    await supabase
      .from('coin_flip_entries')
      .update({ status: 'won', payout: payoutPerWinner })
      .eq('game_id', gameId)
      .eq('user_id', winnerId);

    // Add payout to balance
    const { data: profile } = await supabase
      .from('profiles')
      .select('balance')
      .eq('id', winnerId)
      .single();

    await supabase
      .from('profiles')
      .update({ balance: (profile?.balance || 0) + payoutPerWinner })
      .eq('id', winnerId);

    console.log(`[CoinFlip] Winner ${winnerId} receives $${payoutPerWinner}`);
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

  console.log(`[CoinFlip] Game ${gameId} completed! Winner: ${winnerSide}`);
}
