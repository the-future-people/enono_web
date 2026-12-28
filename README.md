# Enono web

The React side of Enono. The Django server is in
[enono](https://github.com/the-future-people/enono).

- `develop` is where we build and test.
- `main` holds the stable version once the project is live.

Keep both repositories side by side and run `docker compose up -d --wait` in `enono`. It starts the
database, the server and this frontend together, at <http://localhost:5173>.

To check a production build, run `docker compose exec web npm run build` in `enono`.
