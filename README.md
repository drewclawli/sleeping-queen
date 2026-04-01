# Sleeping Queen

A fox-themed original browser card game built with Vite and vanilla JavaScript.

## What it is

This is a lightweight 2-player card game where you face **Fenn the Fox**. Wake sleeping fox queens from the center tableau, steal them with knights, and put enemy queens back to sleep with potions.

## Features

- Vite-powered static app
- Vanilla JS + CSS card UI
- Human vs simple AI fox opponent
- Full game loop with win state and restart
- Core card types:
  - Number cards
  - Kings
  - Knights
  - Dragons
  - Potions
  - Jesters
- Center queen tableau with sleeping / collected states
- Draw pile and discard pile
- Automatic dragon reaction to block knight steals
- Procedural web-audio blips for actions/win moments
- Responsive layout for desktop and mobile
- No copyrighted external assets

## Rules used in this version

- **King**: wake a sleeping queen and collect her
- **Knight**: steal one of your opponent's queens
- **Dragon**: stays in hand until it automatically blocks an incoming knight
- **Potion**: send one of your opponent's queens back to the sleeping tableau
- **Jester**: draw 2, discard 1
- **Number card**: simple discard card in this MVP
- **Win** by collecting **4 queens** or reaching **40 points**

## Development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```

## Notes

- This is an original fox-styled implementation inspired by the general sleeping-queen card-game pattern, not a reproduction of any official art assets.
- The AI is intentionally simple and prioritizes obvious good moves.
