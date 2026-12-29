# Enono web

The React side of Enono. The Django server is in
[enono](https://github.com/the-future-people/enono).

- `develop` is where we build and test.
- `main` holds the stable version once the project is live.

Keep both repositories side by side and run `docker compose up -d --wait` in `enono`. It starts the
database, the server and this frontend together, at <http://localhost:5173>.

To check a production build, run `docker compose exec web npm run build` in `enono`.

`npm test` checks money, counting cash, tax, extras, what an older version left on the device, the offline queue, the kitchen lists, days and weeks, and locking and unlocking the till. `npm run build` also checks the types.

## Where things are

- `src/screens/`: approving a device, sign-in, PIN help, sell, orders, shift, day and kitchen
- `src/store.ts`: what the screens know, and keeping it in step with the server
- `src/queue.ts` and `src/db.ts`: sales kept on the device until the server has them
- `src/saved.ts`: fills in what an older version did not keep on the device yet
- `src/pin.ts`: checks a PIN on the device, so a locked till opens again while offline
- `src/kitchen.ts`: which orders the kitchen screen shows, and which ones the bell rings for
- `src/day.ts`: what a day sheet holds, and grouping days into weeks, months and years
- `public/dishes/`: the food pictures, named after the pictures on the menu. Photos are listed in
  `src/parts/Food.tsx`, with their photographers in `public/photo-credits.html`.
- `src/cash.ts`: notes, coins, and the steps of closing a shift
- `src/tax.ts`: the same tax sum as the server, so the till can charge while offline

## Putting it online

Vercel recognises Vite by itself. Set `VITE_API_URL` to the server's address, without a slash at
the end, and add this site's address to `WEB_ORIGINS` on the server.
