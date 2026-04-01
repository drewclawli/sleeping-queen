import './style.css';

const QUEENS_TO_WIN = 4;
const HAND_SIZE = 5;
const TABLEAU_SIZE = 8;

const QUEEN_POOL = [
  { name: 'Ember Queen', points: 15, mood: 'Brave spark keeper' },
  { name: 'Aurora Queen', points: 10, mood: 'Dawn watcher' },
  { name: 'Maple Queen', points: 5, mood: 'Leaf nest dreamer' },
  { name: 'Cinder Queen', points: 20, mood: 'Midnight tactician' },
  { name: 'Honey Queen', points: 10, mood: 'Story collector' },
  { name: 'Willow Queen', points: 5, mood: 'River whisperer' },
  { name: 'Berry Queen', points: 15, mood: 'Festival dancer' },
  { name: 'Snowtail Queen', points: 10, mood: 'Moonlight scout' }
];

const ACTION_DEFS = {
  king: { label: 'King', symbol: '♔', description: 'Wake a sleeping queen and collect her.' },
  knight: { label: 'Knight', symbol: '⚔', description: 'Steal an opponent queen unless blocked by a dragon.' },
  dragon: { label: 'Dragon', symbol: '🐉', description: 'Reaction: blocks a knight steal from your hand.' },
  potion: { label: 'Potion', symbol: '🧪', description: 'Put one opponent queen back to sleep.' },
  jester: { label: 'Jester', symbol: '🃏', description: 'Draw two cards, then discard one.' }
};

const app = document.querySelector('#app');

let state = null;
let pendingAction = null;
let activeAudio = false;

const shuffle = (items) => {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

const makeNumberCards = () => {
  const deck = [];
  for (let value = 1; value <= 10; value += 1) {
    for (let count = 0; count < 3; count += 1) {
      deck.push({ id: crypto.randomUUID(), type: 'number', value });
    }
  }
  return deck;
};

const makeActionCards = (type, count) => Array.from({ length: count }, () => ({ id: crypto.randomUUID(), type }));

const buildDeck = () =>
  shuffle([
    ...makeNumberCards(),
    ...makeActionCards('king', 6),
    ...makeActionCards('knight', 5),
    ...makeActionCards('dragon', 5),
    ...makeActionCards('potion', 5),
    ...makeActionCards('jester', 4)
  ]);

function createInitialState() {
  const deck = buildDeck();
  const tableau = shuffle(QUEEN_POOL).slice(0, TABLEAU_SIZE).map((queen, index) => ({
    id: `queen-${index}`,
    ...queen,
    asleep: true,
    owner: null
  }));

  const players = [
    { id: 0, name: 'You', fox: '🦊', hand: [], queens: [] },
    { id: 1, name: 'Fenn the Fox', fox: '🦊✨', hand: [], queens: [] }
  ];

  for (let i = 0; i < HAND_SIZE; i += 1) {
    players.forEach((player) => {
      player.hand.push(deck.pop());
    });
  }

  return {
    players,
    tableau,
    deck,
    discard: [],
    turn: 0,
    winner: null,
    log: ['A circle of fox queens naps beneath the lanterns. Wake yours before Fenn does.'],
    phase: 'player',
    lockInput: false
  };
}

function addLog(message) {
  state.log.unshift(message);
  state.log = state.log.slice(0, 10);
}

function getPlayer(id) {
  return state.players[id];
}

function opponentId(id) {
  return id === 0 ? 1 : 0;
}

function countSleepingQueens() {
  return state.tableau.filter((queen) => queen.asleep).length;
}

function drawCard(playerId, count = 1) {
  const player = getPlayer(playerId);
  for (let i = 0; i < count; i += 1) {
    if (state.deck.length === 0) {
      if (state.discard.length === 0) return;
      state.deck = shuffle(state.discard);
      state.discard = [];
      addLog('The discard pile is shuffled back into the moonlit deck.');
    }
    const card = state.deck.pop();
    if (card) player.hand.push(card);
  }
}

function cardTitle(card) {
  if (card.type === 'number') return `${card.value}`;
  return ACTION_DEFS[card.type].label;
}

function cardSubtitle(card) {
  if (card.type === 'number') return 'Number card';
  return ACTION_DEFS[card.type].description;
}

function removeHandCard(playerId, cardId) {
  const player = getPlayer(playerId);
  const index = player.hand.findIndex((card) => card.id === cardId);
  if (index === -1) return null;
  return player.hand.splice(index, 1)[0];
}

function sendToDiscard(card) {
  if (card) state.discard.push(card);
}

function playTone(kind = 'soft') {
  if (!activeAudio) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!playTone.ctx) playTone.ctx = new AudioCtx();
    const ctx = playTone.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = kind === 'win' ? 'triangle' : kind === 'block' ? 'square' : 'sine';
    osc.frequency.value = kind === 'win' ? 660 : kind === 'block' ? 190 : 420;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === 'win' ? 0.35 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (kind === 'win' ? 0.35 : 0.18));
  } catch {
    activeAudio = false;
  }
}

function claimQueen(playerId, queenId) {
  const queen = state.tableau.find((item) => item.id === queenId);
  if (!queen || !queen.asleep) return false;
  queen.asleep = false;
  queen.owner = playerId;
  getPlayer(playerId).queens.push(queen.id);
  addLog(`${getPlayer(playerId).name} wakes ${queen.name} (${queen.points} pts).`);
  playTone('soft');
  return true;
}

function returnQueenToSleep(playerId, queenId) {
  const queen = state.tableau.find((item) => item.id === queenId);
  if (!queen || queen.owner !== playerId) return false;
  const owner = getPlayer(playerId);
  owner.queens = owner.queens.filter((id) => id !== queenId);
  queen.owner = null;
  queen.asleep = true;
  addLog(`${queen.name} curls back into the tableau and falls asleep.`);
  playTone('block');
  return true;
}

function stealQueen(fromId, toId, queenId) {
  const queen = state.tableau.find((item) => item.id === queenId);
  if (!queen || queen.owner !== fromId) return false;
  getPlayer(fromId).queens = getPlayer(fromId).queens.filter((id) => id !== queenId);
  getPlayer(toId).queens.push(queenId);
  queen.owner = toId;
  addLog(`${getPlayer(toId).name} steals ${queen.name}.`);
  playTone('soft');
  return true;
}

function scorePlayer(playerId) {
  return getPlayer(playerId).queens
    .map((id) => state.tableau.find((queen) => queen.id === id)?.points ?? 0)
    .reduce((sum, value) => sum + value, 0);
}

function evaluateWinner() {
  const winner = state.players.find((player) => player.queens.length >= QUEENS_TO_WIN || scorePlayer(player.id) >= 40);
  if (winner) {
    state.winner = winner.id;
    state.lockInput = true;
    addLog(`${winner.name} wins the fox court!`);
    playTone('win');
    return true;
  }
  return false;
}

function refillHand(playerId) {
  while (getPlayer(playerId).hand.length < HAND_SIZE) {
    const before = getPlayer(playerId).hand.length;
    drawCard(playerId, 1);
    if (getPlayer(playerId).hand.length === before) break;
  }
}

function finishTurn() {
  if (evaluateWinner()) {
    render();
    return;
  }
  pendingAction = null;
  state.turn = opponentId(state.turn);
  state.phase = state.turn === 0 ? 'player' : 'ai';
  state.lockInput = state.turn !== 0;
  refillHand(state.turn);
  render();
  if (state.turn === 1) {
    window.setTimeout(runAiTurn, 900);
  }
}

function discardAndEndTurn(card, playerId) {
  sendToDiscard(card);
  refillHand(playerId);
  finishTurn();
}

function useDragonIfPossible(defenderId) {
  const defender = getPlayer(defenderId);
  const dragon = defender.hand.find((card) => card.type === 'dragon');
  if (!dragon) return false;
  defender.hand = defender.hand.filter((card) => card.id !== dragon.id);
  sendToDiscard(dragon);
  addLog(`${defender.name} flashes a dragon and blocks the knight.`);
  playTone('block');
  return true;
}

function queueAction(type, sourceCardId) {
  pendingAction = { type, sourceCardId };
}

function resolveActionSelection(selectionId) {
  if (!pendingAction) return;
  const playerId = state.turn;
  const card = removeHandCard(playerId, pendingAction.sourceCardId);
  if (!card) {
    pendingAction = null;
    render();
    return;
  }

  if (pendingAction.type === 'king') {
    claimQueen(playerId, selectionId);
    sendToDiscard(card);
  }

  if (pendingAction.type === 'knight') {
    const targetPlayer = opponentId(playerId);
    if (!useDragonIfPossible(targetPlayer)) {
      stealQueen(targetPlayer, playerId, selectionId);
    }
    sendToDiscard(card);
  }

  if (pendingAction.type === 'potion') {
    returnQueenToSleep(opponentId(playerId), selectionId);
    sendToDiscard(card);
  }

  refillHand(playerId);
  finishTurn();
}

function discardNumberCard(cardId) {
  const playerId = state.turn;
  const card = removeHandCard(playerId, cardId);
  if (!card) return;
  addLog(`${getPlayer(playerId).name} discards a ${card.value}.`);
  discardAndEndTurn(card, playerId);
}

function playCard(cardId) {
  if (state.turn !== 0 || state.lockInput || state.winner !== null) return;
  const card = getPlayer(0).hand.find((item) => item.id === cardId);
  if (!card) return;

  if (card.type === 'number' || card.type === 'dragon') {
    discardNumberCard(card.id);
    return;
  }

  if (card.type === 'jester') {
    const removed = removeHandCard(0, card.id);
    sendToDiscard(removed);
    drawCard(0, 2);
    const throwaway = getPlayer(0).hand
      .filter((item) => item.type === 'number' || item.type === 'dragon')
      .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0] ?? getPlayer(0).hand[0];
    const discarded = removeHandCard(0, throwaway.id);
    sendToDiscard(discarded);
    addLog('You play a jester, draw two cards, and toss one back into the leaves.');
    refillHand(0);
    finishTurn();
    return;
  }

  if (card.type === 'king') {
    if (countSleepingQueens() === 0) {
      addLog('No queens are sleeping, so the king is discarded for now.');
      discardNumberCard(card.id);
      return;
    }
    queueAction('king', card.id);
    render();
    return;
  }

  if (card.type === 'knight') {
    if (getPlayer(1).queens.length === 0) {
      addLog('Fenn has no queen to steal, so the knight is discarded.');
      discardNumberCard(card.id);
      return;
    }
    queueAction('knight', card.id);
    render();
    return;
  }

  if (card.type === 'potion') {
    if (getPlayer(1).queens.length === 0) {
      addLog('Fenn has no queen awake, so the potion is discarded.');
      discardNumberCard(card.id);
      return;
    }
    queueAction('potion', card.id);
    render();
  }
}

function bestSleepingQueen() {
  return state.tableau.filter((queen) => queen.asleep).sort((a, b) => b.points - a.points)[0] ?? null;
}

function weakestOpponentQueen(targetId) {
  return getPlayer(targetId).queens
    .map((id) => state.tableau.find((queen) => queen.id === id))
    .filter(Boolean)
    .sort((a, b) => a.points - b.points)[0] ?? null;
}

function strongestOpponentQueen(targetId) {
  return getPlayer(targetId).queens
    .map((id) => state.tableau.find((queen) => queen.id === id))
    .filter(Boolean)
    .sort((a, b) => b.points - a.points)[0] ?? null;
}

function aiChooseCard() {
  const ai = getPlayer(1);
  const king = ai.hand.find((card) => card.type === 'king');
  if (king && bestSleepingQueen()) return { card: king, target: bestSleepingQueen().id };

  const knight = ai.hand.find((card) => card.type === 'knight');
  if (knight && getPlayer(0).queens.length) {
    const target = strongestOpponentQueen(0);
    return target ? { card: knight, target: target.id } : null;
  }

  const potion = ai.hand.find((card) => card.type === 'potion');
  if (potion && getPlayer(0).queens.length) {
    const target = weakestOpponentQueen(0);
    return target ? { card: potion, target: target.id } : null;
  }

  const jester = ai.hand.find((card) => card.type === 'jester');
  if (jester) return { card: jester };

  const spareDragon = ai.hand.find((card) => card.type === 'dragon');
  const lowNumber = ai.hand.filter((card) => card.type === 'number').sort((a, b) => a.value - b.value)[0];
  return { card: lowNumber ?? spareDragon ?? ai.hand[0] };
}

function runAiTurn() {
  if (state.winner !== null) return;
  const choice = aiChooseCard();
  if (!choice?.card) {
    finishTurn();
    return;
  }

  const card = removeHandCard(1, choice.card.id);
  if (!card) {
    finishTurn();
    return;
  }

  if (card.type === 'king' && choice.target) {
    claimQueen(1, choice.target);
    sendToDiscard(card);
    refillHand(1);
    finishTurn();
    return;
  }

  if (card.type === 'knight' && choice.target) {
    if (!useDragonIfPossible(0)) {
      stealQueen(0, 1, choice.target);
    }
    sendToDiscard(card);
    refillHand(1);
    finishTurn();
    return;
  }

  if (card.type === 'potion' && choice.target) {
    returnQueenToSleep(0, choice.target);
    sendToDiscard(card);
    refillHand(1);
    finishTurn();
    return;
  }

  if (card.type === 'jester') {
    sendToDiscard(card);
    drawCard(1, 2);
    const throwaway = getPlayer(1).hand
      .filter((item) => item.type === 'number' || item.type === 'dragon')
      .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))[0] ?? getPlayer(1).hand[0];
    const discarded = removeHandCard(1, throwaway.id);
    sendToDiscard(discarded);
    addLog('Fenn flips a jester, draws two cards, and sheds a weak card.');
    refillHand(1);
    finishTurn();
    return;
  }

  addLog(`${getPlayer(1).name} discards ${card.type === 'number' ? card.value : ACTION_DEFS[card.type].label}.`);
  sendToDiscard(card);
  refillHand(1);
  finishTurn();
}

function queenById(id) {
  return state.tableau.find((queen) => queen.id === id);
}

function renderCard(card, playerControlled = false) {
  const action = card.type !== 'number';
  const isPlayable = playerControlled && state.turn === 0 && !state.lockInput && state.winner === null;
  return `
    <button class="card ${action ? 'card-action' : 'card-number'} ${isPlayable ? 'card-playable' : ''}" data-card-id="${card.id}" ${isPlayable ? '' : 'disabled'}>
      <span class="card-corner">${action ? ACTION_DEFS[card.type].symbol : card.value}</span>
      <span class="card-title">${cardTitle(card)}</span>
      <span class="card-subtitle">${cardSubtitle(card)}</span>
      <span class="card-fox">${action ? '🦊' : '🍂'}</span>
    </button>
  `;
}

function renderQueen(queen) {
  const owner = queen.owner !== null ? getPlayer(queen.owner) : null;
  const selectable =
    pendingAction && ((pendingAction.type === 'king' && queen.asleep) || (pendingAction.type !== 'king' && owner && owner.id === 1));
  const classes = ['queen-card'];
  if (queen.asleep) classes.push('sleeping');
  if (!queen.asleep) classes.push('awake');
  if (selectable) classes.push('selectable');
  return `
    <button class="${classes.join(' ')}" data-queen-id="${queen.id}" ${selectable ? '' : 'disabled'}>
      <div class="queen-art ${queen.asleep ? 'queen-art-sleeping' : ''}">
        <span class="queen-emoji">🦊</span>
        <span class="queen-stars">${queen.asleep ? '💤' : '✨'}</span>
      </div>
      <div class="queen-meta">
        <strong>${queen.name}</strong>
        <span>${queen.points} points</span>
        <span>${queen.mood}</span>
        <span>${owner ? `Claimed by ${owner.name}` : queen.asleep ? 'Sleeping in the moon grove' : 'Awake'}</span>
      </div>
    </button>
  `;
}

function renderCollectedQueens(playerId) {
  const player = getPlayer(playerId);
  if (!player.queens.length) {
    return '<div class="empty-note">No queens yet</div>';
  }
  return player.queens
    .map((id) => queenById(id))
    .map(
      (queen) => `
        <div class="mini-queen">
          <span>🦊👑</span>
          <div>
            <strong>${queen.name}</strong>
            <small>${queen.points} pts</small>
          </div>
        </div>
      `
    )
    .join('');
}

function render() {
  const player = getPlayer(0);
  const ai = getPlayer(1);
  const currentTurnText = state.winner !== null
    ? `${getPlayer(state.winner).name} wins the fox court.`
    : state.turn === 0
      ? pendingAction
        ? 'Choose a queen to complete your card.'
        : 'Your turn — play one card.'
      : 'Fenn is plotting a move...';

  app.innerHTML = `
    <div class="shell">
      <header class="hero">
        <div>
          <p class="eyebrow">Foxfire card duel</p>
          <h1>Sleeping Queen</h1>
          <p class="lead">Wake fox queens, steal them with knights, and tuck rivals back to sleep before Fenn outsmarts you.</p>
        </div>
        <div class="hero-actions">
          <button id="new-game" class="pill">New game</button>
          <button id="toggle-audio" class="pill pill-secondary">${activeAudio ? 'Sound on' : 'Enable sound'}</button>
        </div>
      </header>

      <section class="status-bar">
        <div class="status-pill ${state.turn === 0 ? 'active' : ''}">${player.fox} You · ${player.queens.length} queens · ${scorePlayer(0)} pts</div>
        <div class="status-pill center">${currentTurnText}</div>
        <div class="status-pill ${state.turn === 1 ? 'active' : ''}">${ai.fox} Fenn · ${ai.queens.length} queens · ${scorePlayer(1)} pts</div>
      </section>

      <main class="board">
        <section class="panel panel-top">
          <div class="panel-title">
            <h2>Fenn the Fox</h2>
            <span>Hand: ${ai.hand.length} cards</span>
          </div>
          <div class="ai-hand">
            ${ai.hand.map(() => '<div class="card-back"><span>🦊</span><small>Moon deck</small></div>').join('')}
          </div>
          <div class="collection-grid">${renderCollectedQueens(1)}</div>
        </section>

        <section class="center-zone">
          <div class="piles">
            <div class="pile">
              <div class="deck-stack"><span>🦊</span></div>
              <strong>Draw pile</strong>
              <small>${state.deck.length} cards</small>
            </div>
            <div class="pile">
              <div class="deck-stack discard"><span>${state.discard.at(-1)?.type === 'number' ? state.discard.at(-1).value : state.discard.at(-1) ? ACTION_DEFS[state.discard.at(-1).type].symbol : '🍂'}</span></div>
              <strong>Discard</strong>
              <small>${state.discard.length} cards</small>
            </div>
            <div class="rules-blurb">
              <strong>Win by:</strong>
              <span>4 queens or 40 points</span>
              <small>Dragons block knights from your hand automatically.</small>
            </div>
          </div>

          <div class="tableau">
            ${state.tableau.map(renderQueen).join('')}
          </div>
        </section>

        <section class="panel panel-bottom">
          <div class="panel-title">
            <h2>Your den</h2>
            <span>Tap a card to play it</span>
          </div>
          <div class="collection-grid">${renderCollectedQueens(0)}</div>
          <div class="player-hand">
            ${player.hand.map((card) => renderCard(card, true)).join('')}
          </div>
        </section>
      </main>

      <aside class="log-panel">
        <h3>Lantern log</h3>
        <ul>
          ${state.log.map((entry) => `<li>${entry}</li>`).join('')}
        </ul>
      </aside>
    </div>
  `;

  app.querySelector('#new-game')?.addEventListener('click', () => {
    state = createInitialState();
    pendingAction = null;
    render();
  });

  app.querySelector('#toggle-audio')?.addEventListener('click', async () => {
    activeAudio = !activeAudio;
    if (activeAudio) playTone('soft');
    render();
  });

  app.querySelectorAll('[data-card-id]').forEach((button) => {
    button.addEventListener('click', () => playCard(button.dataset.cardId));
  });

  app.querySelectorAll('[data-queen-id]').forEach((button) => {
    button.addEventListener('click', () => resolveActionSelection(button.dataset.queenId));
  });
}

state = createInitialState();
render();
