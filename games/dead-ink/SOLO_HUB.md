# Dead Ink in Solo Hub

This folder is a production build of Dead Ink by Ehsan Sarshar (MIT licence, see LICENSE), with one change to the source before building:

- `src/game/shared/coop.ts`: the co-op relay address can be supplied by the hub (`__SOLO_COOP_URL`), so co-op uses the Solo Hub relay.
